import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"

import type { BestBuyTier } from "@shared/scores"
import { VOICE_LIMITS, VOICE_PROMPTS, type VoiceMessage } from "@shared/voice"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Input } from "@web/components/ui/input"
import { Spinner } from "@web/components/ui/spinner"
import { spokenDeepDive } from "@web/features/voice/deep-dive-summary"
import {
  fetchSpokenReply,
  runDeepDive,
  sendVoiceTurn,
  voiceCapabilitiesQuery,
} from "@web/features/voice/queries"
import { useToggleWatch } from "@web/features/library/queries"
import { useRecorder } from "@web/features/voice/use-recorder"
import { queryKeys } from "@web/lib/query-keys"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

const TIER: BestBuyTier = "mid"
const DEEP_DIVE_TIMEOUT_MS = 300_000

const SILENT_CLIP =
  "data:audio/mpeg;base64,//uQxAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAACcQCA//////////////////////////////////////////////////////////////////8AAAA8TEFNRTMuMTAwAc0AAAAAAAAAABSAJAJAQgAAgAAAAnGMUZoAAAAAAAAAAAAAAAAAAAAA//sQxAADwAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQxCADwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"

async function unlockAudio(element: HTMLAudioElement): Promise<void> {
  element.src = SILENT_CLIP
  element.muted = true
  try {
    await element.play()
    element.pause()
    element.currentTime = 0
  } catch {
    element.muted = false
  }
  element.muted = false
}

interface Turn extends VoiceMessage {
  id: number
  game?: { universeId: number; name: string }
}

const AGREEMENT_PATTERN =
  /\b(yes|yeah|yep|yup|sure|please|ok|okay|do it|go ahead|save it|add it)\b/i
const REFUSAL_PATTERN =
  /\b(no|nope|nah|don'?t|do not|not (?:right )?now|skip|later)\b/i

export function VoiceAssistant() {
  const capabilities = useQuery(voiceCapabilitiesQuery)
  const queryClient = useQueryClient()
  const toggleWatch = useToggleWatch({
    onSuccess: () => undefined,
    onError: () => undefined,
  })
  const [turns, setTurns] = useState<Turn[]>([])
  const [status, setStatus] = useState("")
  const [spokenNow, setSpokenNow] = useState("")
  const [draft, setDraft] = useState("")
  const [analyzing, setAnalyzing] = useState(false)
  const [queuedNotice, setQueuedNotice] = useState("")
  const queuedRef = useRef<string | null>(null)
  const holdMicRef = useRef(false)
  const pendingSaveRef = useRef<{ universeId: number; name: string } | null>(
    null
  )
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const nextIdRef = useRef(0)
  const logRef = useRef<HTMLDivElement>(null)
  const resumeListeningRef = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [turns])

  const speak = async (reply: string) => {
    if (capabilities.data?.speech !== true) return
    try {
      const blob = await fetchSpokenReply(reply, AbortSignal.timeout(60_000))
      const url = URL.createObjectURL(blob)
      const audio = audioRef.current ?? new Audio()
      audioRef.current = audio
      audio.muted = false
      audio.src = url
      setSpokenNow(reply)
      audio.onended = () => {
        URL.revokeObjectURL(url)
        setSpokenNow("")
        if (!holdMicRef.current) void resumeListeningRef.current?.()
      }
      await audio.play()
    } catch {
      setSpokenNow("")
      setStatus("Playback is unavailable, but the reply is written above.")
      if (!holdMicRef.current) void resumeListeningRef.current?.()
    }
  }

  const stopSpeaking = () => {
    const audio = audioRef.current
    if (audio !== null && !audio.paused) {
      audio.pause()
      audio.currentTime = 0
    }
    setSpokenNow("")
    void resumeListeningRef.current?.()
  }

  const turnMutation = useMutation({
    mutationFn: async (input: { audio: Blob | null; text: string | null }) => {
      const history: VoiceMessage[] = turns
        .slice(-VOICE_LIMITS.historyTurns)
        .map((turn) => ({ role: turn.role, content: turn.content }))
      return sendVoiceTurn({
        audio: input.audio,
        text: input.text,
        tier: TIER,
        history,
        signal: AbortSignal.timeout(150_000),
      })
    },
    onMutate: () => {
      holdMicRef.current = true
      recorder.stop()
      setStatus("Thinking...")
    },
    onSuccess: async (result) => {
      if (result.transcript.length === 0) {
        holdMicRef.current = false
        setStatus("I did not catch that. Try again.")
        return
      }
      if (await answerSaveOffer(result.transcript)) return
      setTurns((current) => [
        ...current,
        { id: nextIdRef.current++, role: "user", content: result.transcript },
        { id: nextIdRef.current++, role: "assistant", content: result.reply },
      ])
      setStatus("")
      if (result.action !== null) {
        holdMicRef.current = true
        setAnalyzing(true)
        await speak(result.reply)
        await runAnalysis(result.action.universeId, result.action.gameName)
        return
      }
      holdMicRef.current = false
      await speak(result.reply)
    },
    onError: () => {
      holdMicRef.current = false
      setStatus("Something went wrong. Try again.")
    },
  })

  const answerSaveOffer = async (said: string): Promise<boolean> => {
    const pending = pendingSaveRef.current
    if (pending === null) return false
    const refused = REFUSAL_PATTERN.test(said)
    const agreed = !refused && AGREEMENT_PATTERN.test(said)
    if (!agreed && !refused) return false
    pendingSaveRef.current = null
    let reply: string
    if (agreed) {
      try {
        await toggleWatch.mutateAsync({
          universeId: pending.universeId,
          watched: true,
        })
        reply = `Saved ${pending.name} to your watchlist.`
      } catch {
        reply = `I could not save ${pending.name}. You can add it from the game page.`
      }
    } else {
      reply = "No problem, I have left it alone."
    }
    setTurns((current) => [
      ...current,
      { id: nextIdRef.current++, role: "user", content: said },
      { id: nextIdRef.current++, role: "assistant", content: reply },
    ])
    await speak(reply)
    return true
  }

  const runAnalysis = async (universeId: number, gameName: string) => {
    recorder.stop()
    setStatus(
      "Running the deep dive. Your microphone is off until it finishes."
    )
    let summary: string
    try {
      const content = await runDeepDive(
        universeId,
        AbortSignal.timeout(DEEP_DIVE_TIMEOUT_MS)
      )
      summary = spokenDeepDive(gameName, content)
    } catch {
      summary =
        "The deep dive did not finish. You can try again from the game page."
    }
    setAnalyzing(false)
    setStatus("")
    setTurns((current) => [
      ...current,
      {
        id: nextIdRef.current++,
        role: "assistant",
        content: summary,
        game: { universeId, name: gameName },
      },
    ])
    pendingSaveRef.current = { universeId, name: gameName }
    holdMicRef.current = false
    await speak(summary)
    await queryClient.invalidateQueries({
      queryKey: queryKeys.games.insights(universeId),
    })
    const queued = queuedRef.current
    queuedRef.current = null
    setQueuedNotice("")
    if (queued !== null) turnMutation.mutate({ audio: null, text: queued })
  }

  const recorder = useRecorder({
    onUtterance: (audio) => turnMutation.mutate({ audio, text: null }),
  })

  useEffect(() => {
    resumeListeningRef.current = recorder.start
  }, [recorder.start])

  const handleMicPress = async () => {
    if (recorder.state === "recording") {
      recorder.stop()
      return
    }
    if (audioRef.current === null) {
      const element = new Audio()
      audioRef.current = element
      void unlockAudio(element)
    }
    setStatus("")
    await recorder.start()
  }

  if (capabilities.data?.transcription === false) {
    return (
      <PageShell width="narrow">
        <StateView
          icon={Icons.Search}
          title="Voice assistant is off"
          description="No transcription key is configured on this server."
        />
      </PageShell>
    )
  }

  const busy = turnMutation.isPending
  const listening = recorder.state === "recording"
  const speakingReply = spokenNow.length > 0

  return (
    <PageShell width="narrow">
      <h1 className="text-xl font-semibold tracking-tight select-none">
        Voice assistant
      </h1>
      <p className="text-muted mt-1 text-sm">
        Ask what is worth looking at today. Every figure comes from your indexed
        data. It listens again on its own once it has finished speaking.
      </p>

      <Card className="mt-4 gap-0 p-4">
        <div
          ref={logRef}
          className="flex max-h-96 min-h-32 flex-col gap-3 overflow-y-auto"
        >
          {turns.length === 0 ? (
            <div className="flex flex-col gap-2 py-2">
              {VOICE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    turnMutation.mutate({ audio: null, text: prompt })
                  }
                  className="hover:bg-surface text-muted hover:text-foreground rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={cn(
                  "max-w-[85%] rounded-xl px-3 py-2 text-sm",
                  turn.role === "user"
                    ? "bg-primary/15 self-end"
                    : "bg-surface self-start"
                )}
              >
                {turn.content}
                {turn.game !== undefined && (
                  <Link
                    to="/games/$universeId"
                    params={{ universeId: turn.game.universeId }}
                    className="text-primary mt-2 flex items-center gap-1 text-xs font-medium hover:underline"
                  >
                    <Icons.Search className="size-3" aria-hidden />
                    {`Open ${turn.game.name}`}
                  </Link>
                )}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            const question = draft.trim()
            if (question.length === 0) return
            setDraft("")
            if (analyzing) {
              queuedRef.current = question
              setQueuedNotice(question)
              return
            }
            if (busy) return
            turnMutation.mutate({ audio: null, text: question })
          }}
          className="mt-4 flex items-center gap-2 border-t pt-4"
        >
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Type a question, or use the mic"
            aria-label="Ask a question"
            disabled={busy}
            className="min-w-0 flex-1"
          />
          <Button
            type="submit"
            size="sm"
            iconOnly
            aria-label="Send question"
            disabled={busy || draft.trim().length === 0}
          >
            <Icons.Send aria-hidden />
          </Button>
          {speakingReply ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              iconOnly
              aria-label="Stop speaking"
              onClick={() => stopSpeaking()}
            >
              <Icons.Close aria-hidden />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={listening ? "destructive" : "outline"}
              iconOnly
              aria-label={listening ? "Stop listening" : "Start listening"}
              disabled={busy || analyzing || recorder.state === "unsupported"}
              onClick={() => void handleMicPress()}
            >
              <Icons.Microphone aria-hidden />
            </Button>
          )}
        </form>

        {queuedNotice.length > 0 && (
          <p className="text-muted mt-2 text-xs">
            {`Queued until the deep dive finishes: "${queuedNotice}"`}
          </p>
        )}

        <div className="mt-2 flex items-center gap-3">
          {(busy || analyzing) && <Spinner className="size-4" />}
          <span className="text-muted min-w-0 flex-1 truncate text-xs">
            {recorder.state === "unsupported"
              ? "This browser cannot record audio."
              : recorder.state === "denied"
                ? "Microphone access was blocked."
                : speakingReply
                  ? "Speaking. It listens again when it finishes."
                  : listening
                    ? recorder.speaking
                      ? "Listening..."
                      : "Pause for three seconds to send."
                    : status}
          </span>
        </div>
      </Card>
    </PageShell>
  )
}
