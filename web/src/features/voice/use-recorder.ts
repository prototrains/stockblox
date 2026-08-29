import { useEffect, useRef, useState } from "react"

const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/aac",
]

const SILENCE_HOLD_MS = 3000
const SPEECH_RMS_THRESHOLD = 0.015
const ANALYSER_FFT_SIZE = 1024
const SILENCE_POLL_MS = 150
const MAX_UTTERANCE_MS = 30_000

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

function rmsOf(samples: Float32Array): number {
  let total = 0
  for (const sample of samples) total += sample * sample
  return Math.sqrt(total / samples.length)
}

interface UseRecorderOptions {
  onUtterance: (audio: Blob) => void
  onSpeechStart?: () => void
}

export function useRecorder({
  onUtterance,
  onSpeechStart,
}: UseRecorderOptions) {
  const [state, setState] = useState<RecorderState>(() =>
    recordingSupported() ? "idle" : "unsupported"
  )
  const [speaking, setSpeaking] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const cleanupRef = useRef<(() => void) | null>(null)
  const deliverRef = useRef(onUtterance)
  const speechStartRef = useRef(onSpeechStart)

  useEffect(() => {
    deliverRef.current = onUtterance
    speechStartRef.current = onSpeechStart
  }, [onUtterance, onSpeechStart])

  const stop = () => {
    const recorder = recorderRef.current
    recorderRef.current = null
    setState("idle")
    setSpeaking(false)
    if (recorder !== null && recorder.state !== "inactive") recorder.stop()
    cleanupRef.current?.()
    cleanupRef.current = null
  }

  const start = async () => {
    if (!recordingSupported()) {
      setState("unsupported")
      return
    }
    if (recorderRef.current !== null) return
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch {
      setState("denied")
      return
    }

    const mimeType = supportedMimeType()
    const recorder = new MediaRecorder(
      stream,
      mimeType === undefined ? undefined : { mimeType }
    )
    chunksRef.current = []

    const context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = ANALYSER_FFT_SIZE
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)

    let heardSpeech = false
    let lastSpeechAt = Date.now()
    const startedAt = Date.now()

    const poll = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      const loud = rmsOf(samples) >= SPEECH_RMS_THRESHOLD
      if (loud) {
        if (!heardSpeech) speechStartRef.current?.()
        heardSpeech = true
        lastSpeechAt = Date.now()
        setSpeaking(true)
      } else if (Date.now() - lastSpeechAt > SILENCE_HOLD_MS / 3) {
        setSpeaking(false)
      }
      const quietLongEnough = Date.now() - lastSpeechAt >= SILENCE_HOLD_MS
      const tooLong = Date.now() - startedAt >= MAX_UTTERANCE_MS
      if ((heardSpeech && quietLongEnough) || tooLong) stop()
    }, SILENCE_POLL_MS)

    cleanupRef.current = () => {
      window.clearInterval(poll)
      for (const track of stream.getTracks()) track.stop()
      void context.close()
    }

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data)
    }
    recorder.onstop = () => {
      if (chunksRef.current.length === 0 || !heardSpeech) return
      deliverRef.current(
        new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        })
      )
    }

    recorderRef.current = recorder
    recorder.start()
    setState("recording")
  }

  useEffect(() => () => cleanupRef.current?.(), [])

  return { state, speaking, start, stop }
}
