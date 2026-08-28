import { useEffect, useRef, useState } from "react"

import { cn } from "@web/lib/utils"

const GRADIENT_COLORS = ["#0d3f8a", "#1772e6", "#54cdf2"] as const
const GRADIENT_SPEED = 0.35
const GRADIENT_SCALE = 1.1
const GRADIENT_NOISE = 0.08

const UNIFORM_FLOAT_COUNT = 20
const UNIFORM_BYTE_LENGTH = UNIFORM_FLOAT_COUNT * Float32Array.BYTES_PER_ELEMENT
const COLOR_FLOAT_STRIDE = 4
const UNIFORM_SLOT = {
  colors: 0,
  resolution: 12,
  time: 14,
  speed: 15,
  scale: 16,
  noise: 17,
} as const

const MAX_PIXEL_RATIO = 2

const SHADER = `
struct Uniforms {
  colorStart: vec3f,
  colorMid: vec3f,
  colorEnd: vec3f,
  resolution: vec2f,
  time: f32,
  speed: f32,
  scale: f32,
  noise: f32,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
  var corners = array<vec2f, 6>(
    vec2f(-1.0, -1.0),
    vec2f( 1.0, -1.0),
    vec2f(-1.0,  1.0),
    vec2f(-1.0,  1.0),
    vec2f( 1.0, -1.0),
    vec2f( 1.0,  1.0),
  );
  let corner = corners[vertexIndex];
  var output: VertexOutput;
  output.position = vec4f(corner, 0.0, 1.0);
  output.uv = corner * 0.5 + 0.5;
  return output;
}

fn gradientNoise(point: vec2f) -> f32 {
  return fract(sin(dot(point, vec2f(12.9898, 78.233))) * 43758.5453);
}

fn stripeGradient(uv: vec2f, time: f32) -> vec3f {
  let point = ((uv * uniforms.resolution * 2.0 - uniforms.resolution) / (uniforms.resolution.x + uniforms.resolution.y) * 2.0) * uniforms.scale;
  let phase = time * 0.7;
  var angle = 4.0 * point.y - sin(-point.x * 3.0 + point.y - phase);
  angle = smoothstep(cos(angle) * 0.7, sin(angle) * 0.7 + 1.0, cos(angle - 4.0 * point.y) - sin(angle + 3.0 * point.x));

  let warped = (cos(angle) * point + sin(angle) * vec2f(-point.y, point.x)) * 0.5 + 0.5;
  var color = mix(uniforms.colorStart, uniforms.colorMid, saturate(warped.x));

  color = mix(color, uniforms.colorEnd, saturate(warped.y));
  color = color * (color + 0.6 * sqrt(color));

  return clamp(color, vec3f(0.0), vec3f(1.0));
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
  let uv = input.uv;
  let time = uniforms.time * uniforms.speed;

  var color = stripeGradient(uv, time);

  if (uniforms.noise > 0.001) {
    let grain = gradientNoise(uv * 200.0 + time * 0.1);
    color = color * (1.0 - uniforms.noise * 0.4 + uniforms.noise * grain * 0.4);
  }

  return vec4f(color, 1.0);
}
`

function hexToUnitRgb(hex: string): [number, number, number] {
  const packed = Number.parseInt(hex.replace("#", ""), 16)
  return [
    ((packed >> 16) & 255) / 255,
    ((packed >> 8) & 255) / 255,
    (packed & 255) / 255,
  ]
}

function buildUniformData(): Float32Array {
  const uniformData = new Float32Array(UNIFORM_FLOAT_COUNT)
  for (const [colorIndex, hex] of GRADIENT_COLORS.entries()) {
    uniformData.set(
      hexToUnitRgb(hex),
      UNIFORM_SLOT.colors + colorIndex * COLOR_FLOAT_STRIDE
    )
  }
  uniformData[UNIFORM_SLOT.speed] = GRADIENT_SPEED
  uniformData[UNIFORM_SLOT.scale] = GRADIENT_SCALE
  uniformData[UNIFORM_SLOT.noise] = GRADIENT_NOISE
  return uniformData
}

export function GradientBackdrop({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [painted, setPainted] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent || !navigator.gpu) return undefined

    let animationFrame = 0
    let device: GPUDevice | null = null
    let observer: ResizeObserver | null = null
    let disposed = false
    let firstFramePainted = false

    const dimensions = { width: 1, height: 1 }

    const resize = () => {
      const pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO)
      dimensions.width = parent.clientWidth
      dimensions.height = parent.clientHeight
      canvas.width = Math.max(1, Math.round(dimensions.width * pixelRatio))
      canvas.height = Math.max(1, Math.round(dimensions.height * pixelRatio))
    }

    void (async () => {
      const adapter = await navigator.gpu.requestAdapter({
        powerPreference: "high-performance",
      })
      if (!adapter) return

      const gpuDevice = await adapter.requestDevice()
      if (disposed) {
        gpuDevice.destroy()
        return
      }
      device = gpuDevice

      const context = canvas.getContext("webgpu")
      if (!context) return

      const format = navigator.gpu.getPreferredCanvasFormat()
      resize()
      context.configure({ device: gpuDevice, format, alphaMode: "opaque" })

      const shaderModule = gpuDevice.createShaderModule({ code: SHADER })
      const pipeline = gpuDevice.createRenderPipeline({
        layout: "auto",
        vertex: { module: shaderModule, entryPoint: "vertexMain" },
        fragment: {
          module: shaderModule,
          entryPoint: "fragmentMain",
          targets: [{ format }],
        },
        primitive: { topology: "triangle-list" },
      })

      const uniformBuffer = gpuDevice.createBuffer({
        size: UNIFORM_BYTE_LENGTH,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
      const bindGroup = gpuDevice.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
      })

      const uniformData = buildUniformData()

      observer = new ResizeObserver(resize)
      observer.observe(parent)

      const start = performance.now()
      const renderFrame = (now: number) => {
        if (disposed) return

        uniformData[UNIFORM_SLOT.resolution] = dimensions.width
        uniformData[UNIFORM_SLOT.resolution + 1] = dimensions.height
        uniformData[UNIFORM_SLOT.time] = (now - start) / 1000
        gpuDevice.queue.writeBuffer(uniformBuffer, 0, uniformData)

        const encoder = gpuDevice.createCommandEncoder()
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: context.getCurrentTexture().createView(),
              loadOp: "clear",
              storeOp: "store",
              clearValue: { r: 0, g: 0, b: 0, a: 1 },
            },
          ],
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, bindGroup)
        pass.draw(6)
        pass.end()
        gpuDevice.queue.submit([encoder.finish()])

        if (!firstFramePainted) {
          firstFramePainted = true
          setPainted(true)
        }

        animationFrame = requestAnimationFrame(renderFrame)
      }

      animationFrame = requestAnimationFrame(renderFrame)
    })()

    return () => {
      disposed = true
      cancelAnimationFrame(animationFrame)
      observer?.disconnect()
      device?.destroy()
    }
  }, [])

  return (
    <div className={cn("bg-background", className)}>
      <canvas
        ref={canvasRef}
        className={cn(
          "block size-full transition-opacity duration-100 ease-out select-none",
          painted ? "opacity-100" : "opacity-0"
        )}
        aria-label="Animated gradient background"
      />
    </div>
  )
}
