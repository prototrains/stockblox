import { useUser } from "@clerk/react"
import { useQuery } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { QueryView } from "@web/components/shared/query-view"
import { Button, ButtonLink } from "@web/components/ui/button"
import { Input } from "@web/components/ui/input"
import { Skeleton } from "@web/components/ui/skeleton"
import { Textarea } from "@web/components/ui/textarea"
import {
  gameContactQuery,
  useRefreshContact,
  type ContactDetails,
} from "@web/features/game-detail/queries"
import { Icons, type IconComponent } from "@web/lib/icons"

const SOCIAL_ICONS: Record<string, IconComponent> = {
  discord: Icons.Discord,
  facebook: Icons.Facebook,
  twitch: Icons.Twitch,
  twitter: Icons.Twitter,
  youtube: Icons.YouTube,
}

interface OutreachSeed {
  signature: string
  ownerUsername: string | null
  creatorName: string
  gameName: string
}

function outreachDraft(seed: OutreachSeed): { subject: string; body: string } {
  const recipient =
    seed.ownerUsername === null || seed.ownerUsername.length === 0
      ? seed.creatorName
      : `@${seed.ownerUsername}`
  return {
    subject: `Acquisition Inquiry - ${seed.gameName}`,
    body: [
      `Hi ${recipient},`,
      "",
      `I came across ${seed.gameName} and I'm genuinely impressed by what you've built. I'd love to discuss a potential acquisition or partnership opportunity.`,
      "",
      "Would you be open to a quick conversation?",
      "",
      `- ${seed.signature}`,
    ].join("\n"),
  }
}

function Fact({
  label,
  value,
  children,
}: {
  label: string
  value: string
  children?: ReactNode
}) {
  return (
    <div className="text-sm">
      <span className="text-foreground/55 select-none">{label}</span>{" "}
      <span className="font-medium">{value}</span>
      {children}
    </div>
  )
}

function SubGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h4 className="text-foreground/70 text-xs font-semibold select-none">
        {title}
      </h4>
      {children}
    </div>
  )
}

function OutreachDraft({
  seed,
  mailto,
}: {
  seed: OutreachSeed
  mailto: string | null
}) {
  const initial = outreachDraft(seed)
  const [subject, setSubject] = useState(initial.subject)
  const [body, setBody] = useState(initial.body)
  const edited = subject !== initial.subject || body !== initial.body
  const mailHref =
    mailto === null
      ? null
      : `mailto:${mailto}?${new URLSearchParams({ subject, body }).toString()}`

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`)
      toast.success("Outreach message copied")
    } catch {
      toast.error("Copy failed - select and copy manually")
    }
  }

  return (
    <SubGroup title="Outreach draft">
      <div className="flex flex-col gap-2 rounded-lg border bg-white/3 p-2.5">
        <Input
          type="text"
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          aria-label="Outreach subject"
          className="font-medium"
        />
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-label="Outreach message"
          className="min-h-32 font-mono leading-relaxed"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="xs"
            onClick={() => {
              void copyMessage()
            }}
          >
            <Icons.Copy aria-hidden />
            Copy message
          </Button>
          {mailHref !== null && (
            <ButtonLink
              variant="outline"
              size="xs"
              icon={<Icons.Mail aria-hidden />}
              render={<a href={mailHref} />}
            >
              Open in mail
            </ButtonLink>
          )}
          {edited && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                setSubject(initial.subject)
                setBody(initial.body)
              }}
            >
              <Icons.Refresh aria-hidden />
              Reset
            </Button>
          )}
          <p className="text-foreground/45 text-2xs ml-auto select-none">
            Signed as {seed.signature}
          </p>
        </div>
      </div>
    </SubGroup>
  )
}

function ContactDetailsView({
  details,
  fetchedAtMs,
  gameName,
  signature,
}: {
  details: ContactDetails
  fetchedAtMs: number
  gameName: string
  signature: string
}) {
  const emailSocial = details.socials.find(
    (social) => social.type.toLowerCase() === "email"
  )
  const seed: OutreachSeed = {
    signature,
    ownerUsername: details.ownerUsername,
    creatorName: details.creatorName,
    gameName,
  }
  const hasChannels =
    details.socials.length > 0 ||
    details.discordInvites.length > 0 ||
    details.devforumUrl !== null

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-1">
        <Fact label="Creator" value={details.creatorName}>
          <span className="text-foreground/55 ml-1 select-none">
            ({details.creatorType})
          </span>
        </Fact>
        {details.ownerUsername !== null && (
          <Fact label="Owner" value={details.ownerUsername} />
        )}
      </div>
      {!hasChannels && (
        <p className="text-foreground/60 text-sm">
          No public contact channels found.
        </p>
      )}
      {details.socials.length > 0 && (
        <SubGroup title="Social links">
          <div className="flex flex-wrap gap-1.5">
            {details.socials.map((social) => {
              const SocialIcon = SOCIAL_ICONS[social.type.toLowerCase()]
              return (
                <ButtonLink
                  key={`${social.type}-${social.url}`}
                  variant="outline"
                  size="sm"
                  icon={
                    SocialIcon === undefined ? undefined : (
                      <SocialIcon aria-hidden />
                    )
                  }
                  render={
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                >
                  {social.type}
                </ButtonLink>
              )
            })}
          </div>
        </SubGroup>
      )}
      {details.discordInvites.length > 0 && (
        <SubGroup title="Discord invites">
          <ul className="flex flex-col gap-1">
            {details.discordInvites.map((invite) => (
              <li key={invite}>
                <a
                  href={invite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link text-sm break-all hover:underline"
                >
                  {invite}
                </a>
              </li>
            ))}
          </ul>
        </SubGroup>
      )}
      {details.devforumUrl !== null && (
        <SubGroup title="Dev forum">
          <a
            href={details.devforumUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link text-sm break-all hover:underline"
          >
            {details.devforumUrl}
          </a>
        </SubGroup>
      )}
      <OutreachDraft
        key={`${details.creatorId}:${details.ownerUsername ?? ""}:${signature}`}
        seed={seed}
        mailto={emailSocial?.url ?? null}
      />
      <p className="text-foreground/45 text-xs select-none">
        Scanned {new Date(fetchedAtMs).toLocaleString()}
      </p>
    </div>
  )
}

interface ContactPanelProps {
  universeId: number
  gameName: string
}

export function ContactPanel({ universeId, gameName }: ContactPanelProps) {
  const { user } = useUser()
  const contact = useQuery(gameContactQuery(universeId))
  const refresh = useRefreshContact(universeId)
  const hasDetails = contact.data?.status === "ready"
  const signature =
    user?.username ??
    user?.primaryEmailAddress?.emailAddress ??
    "StockBlox user"

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight select-none">
          Developer contact
        </h3>
        <Button
          size="sm"
          variant={hasDetails ? "outline" : "default"}
          onClick={() => refresh.mutate()}
          loading={refresh.isPending}
          icon={
            hasDetails ? (
              <Icons.Refresh aria-hidden />
            ) : (
              <Icons.Search aria-hidden />
            )
          }
        >
          {hasDetails ? "Rescan" : "Look up"}
        </Button>
      </div>

      {refresh.isError && (
        <p className="text-danger-bright text-sm">
          Lookup failed: {refresh.error.message}
        </p>
      )}

      <QueryView query={contact} loading={<Skeleton className="h-16 w-full" />}>
        {(payload) =>
          payload.status === "none" ? (
            <p className="text-foreground/60 text-sm">
              We haven't scanned contact data for this developer yet.
            </p>
          ) : (
            <ContactDetailsView
              details={payload.payload}
              fetchedAtMs={payload.fetchedAtMs}
              gameName={gameName}
              signature={signature}
            />
          )
        }
      </QueryView>
    </div>
  )
}
