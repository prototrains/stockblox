import { useCallback, useRef, useState } from "react"

const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
]

export type RecorderState = "idle" | "recording" | "unsupported" | "denied"

function supportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined
  return PREFERRED_MIME_TYPES.find((type) =>
    MediaRecorder.isTypeSupported(type)
  )
}

function recordingSupported(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    (navigator.mediaDevices as MediaDevices | undefined) !== undefined
  )
}

export function useRecorder() {
  const [state, setState] = useState<RecorderState>(() =>
    recordingSupported() ? "idle" : "unsupported"
  )
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const resolveRef = useRef<((audio: Blob | null) => void) | null>(null)

  const start = useCallback(async () => {
    if (!recordingSupported()) {
      setState("unsupported")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = supportedMimeType()
      const recorder = new MediaRecorder(
        stream,
        mimeType === undefined ? undefined : { mimeType }
      )
      chunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        for (const track of stream.getTracks()) track.stop()
        const audio =
          chunksRef.current.length === 0
            ? null
            : new Blob(chunksRef.current, {
                type: recorder.mimeType || "audio/webm",
              })
        resolveRef.current?.(audio)
        resolveRef.current = null
      }
      recorderRef.current = recorder
      recorder.start()
      setState("recording")
    } catch {
      setState("denied")
    }
  }, [])

  const stop = useCallback(async (): Promise<Blob | null> => {
    const recorder = recorderRef.current
    if (recorder === null || recorder.state === "inactive") return null
    const finished = new Promise<Blob | null>((resolve) => {
      resolveRef.current = resolve
    })
    recorder.stop()
    recorderRef.current = null
    setState("idle")
    return finished
  }, [])

  return { state, start, stop }
}
