import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type UIEvent,
} from "react"
import { toast } from "sonner"

import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Textarea } from "@web/components/ui/textarea"
import { MAX_OFFER_MESSAGE_LENGTH } from "@web/features/offers/offer-form"
import {
  useSendOfferMessage,
  type OfferMessage,
} from "@web/features/offers/queries"
import { apiErrorMessage } from "@web/lib/api/errors"
import { formatCount, formatRelativeTime } from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

const BOTTOM_PROXIMITY_PX = 48

interface OfferChatPanelProps {
  publicId: string
  messages: readonly OfferMessage[]
  currentUserId: string
}

export function OfferChatPanel({
  publicId,
  messages,
  currentUserId,
}: OfferChatPanelProps) {
  const [draft, setDraft] = useState("")
  const sendMessage = useSendOfferMessage(publicId)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pinnedToBottomRef = useRef(true)
  const messageCount = messages.length

  useEffect(() => {
    const container = scrollRef.current
    if (container === null || !pinnedToBottomRef.current) return
    container.scrollTop = container.scrollHeight
  }, [messageCount])

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
    pinnedToBottomRef.current =
      scrollHeight - scrollTop - clientHeight <= BOTTOM_PROXIMITY_PX
  }

  function submitMessage() {
    const body = draft.trim()
    if (body.length === 0) return
    pinnedToBottomRef.current = true
    setDraft("")
    sendMessage.mutate(
      { body },
      {
        onError: (error) => {
          setDraft(body)
          toast.error(apiErrorMessage(error))
        },
      }
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitMessage()
  }

  return (
    <Card className="gap-0 p-0">
      <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
        <h2 className="text-sm font-semibold tracking-tight">Chat</h2>
        <span className="text-muted text-xs select-none">
          {formatCount(messageCount, "message")}
        </span>
      </div>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="max-h-105 min-h-50 overflow-y-auto bg-white/1 px-5 py-4"
      >
        {messageCount === 0 ? (
          <p className="text-muted py-8 text-center text-sm select-none">
            No messages yet. Discuss terms, ask questions, share context.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isMine={message.authorUserId === currentUserId}
              />
            ))}
          </ul>
        )}
      </div>
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t p-3"
      >
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Send a message..."
          maxLength={MAX_OFFER_MESSAGE_LENGTH}
          className="min-h-7 flex-1 resize-none"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault()
              submitMessage()
            }
          }}
        />
        <Button
          type="submit"
          size="sm"
          icon={<Icons.Send aria-hidden />}
          disabled={draft.trim().length === 0}
          loading={sendMessage.isPending}
        >
          Send
        </Button>
      </form>
    </Card>
  )
}

function MessageBubble({
  message,
  isMine,
}: {
  message: OfferMessage
  isMine: boolean
}) {
  const now = useNow()

  return (
    <li
      className={cn(
        "flex flex-col gap-1",
        isMine ? "items-end" : "items-start"
      )}
    >
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-line",
          isMine
            ? "bg-primary text-primary-foreground rounded-br-sm"
            : "bg-surface text-foreground rounded-bl-sm border"
        )}
      >
        {message.body}
      </div>
      <p className="text-muted text-2xs select-none">
        {isMine ? "you" : message.authorUsername} ·{" "}
        {formatRelativeTime(message.createdAt, now)}
      </p>
    </li>
  )
}
