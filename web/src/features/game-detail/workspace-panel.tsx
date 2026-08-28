import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"

import { ACQUISITION_STATUSES, type AcquisitionStatus } from "@shared/deals"
import { StatusPill, ToneDot, tonePillClass } from "@web/components/shared/tone"
import { Button, ButtonLink } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import { Textarea } from "@web/components/ui/textarea"
import {
  gameFoldersQuery,
  useToggleFolderMembership,
} from "@web/features/folders/queries"
import { ContactPanel } from "@web/features/game-detail/contact-panel"
import { useGameAnnotationActions } from "@web/features/library/annotation-actions"
import { useSetNote } from "@web/features/library/queries"
import {
  ACQUISITION_STATUS_LABELS,
  ACQUISITION_STATUS_TONES,
} from "@web/lib/display"
import { Icons } from "@web/lib/icons"
import { cn, type CssVarStyle } from "@web/lib/utils"

const NOTE_MAX_LENGTH = 4000

interface WorkspacePanelProps {
  universeId: number
  gameName: string
}

export function WorkspacePanel({ universeId, gameName }: WorkspacePanelProps) {
  const actions = useGameAnnotationActions(universeId, gameName, {
    announceStatus: false,
  })
  const folders = useQuery(gameFoldersQuery(universeId))
  const toggleFolderMembership = useToggleFolderMembership()
  const setNote = useSetNote({
    onSuccess: () => toast.success("Note saved"),
    onError: () => toast.error("Could not save the note"),
  })
  const folderItems = folders.data?.items ?? []
  const selectedFolders = folderItems.filter((folder) => folder.hasGame).length
  const pendingFolderId = toggleFolderMembership.isPending
    ? (toggleFolderMembership.variables?.folderId ?? null)
    : null

  return (
    <Card className="gap-0 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold select-none">Workspace</h2>
        {actions.status !== null && (
          <StatusPill
            size="md"
            tone={ACQUISITION_STATUS_TONES[actions.status]}
            label={ACQUISITION_STATUS_LABELS[actions.status]}
          />
        )}
      </div>

      <div className="mt-5">
        <p className="mb-3 text-sm font-semibold select-none">Deal stage</p>
        <div className="grid grid-cols-2 gap-2">
          {ACQUISITION_STATUSES.map((status) => (
            <StatusButton
              key={status}
              status={status}
              active={actions.status === status}
              onClick={() =>
                actions.setStatus(actions.status === status ? null : status)
              }
            />
          ))}
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold select-none">Folders</p>
          {folderItems.length > 0 && (
            <span className="text-foreground/55 tabular text-xs select-none">
              {selectedFolders} of {folderItems.length}
            </span>
          )}
        </div>
        {folders.isPending ? (
          <div className="flex flex-wrap gap-1.5">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        ) : folders.isError ? (
          <p className="text-foreground/60 text-sm">Folders are unavailable.</p>
        ) : folderItems.length === 0 ? (
          <p className="text-foreground/60 text-sm">
            Create folders to group games you're tracking.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {folderItems.map((folder) => (
              <FolderChip
                key={folder.id}
                name={folder.name}
                color={folder.color}
                selected={folder.hasGame}
                pending={pendingFolderId === folder.id}
                onToggle={() =>
                  toggleFolderMembership.mutate(
                    {
                      folderId: folder.id,
                      universeId,
                      member: !folder.hasGame,
                    },
                    {
                      onError: () =>
                        toast.error(
                          folder.hasGame
                            ? "Could not remove from the folder"
                            : "Could not add to the folder"
                        ),
                    }
                  )
                }
              />
            ))}
          </div>
        )}
      </div>

      <div className="mt-5">
        <p className="mb-3 text-sm font-semibold select-none">Notes</p>
        {actions.isLoaded ? (
          <NoteForm
            key={`${universeId}:${actions.note ?? ""}`}
            initialNote={actions.note ?? ""}
            pending={setNote.isPending}
            onSave={(note) => setNote.mutate({ universeId, note })}
          />
        ) : (
          <Skeleton className="h-24 w-full" />
        )}
      </div>

      <div className="mt-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-semibold select-none">Make an offer</p>
          <ButtonLink
            size="sm"
            className="shrink-0"
            icon={<Icons.Plus aria-hidden />}
            render={
              <Link
                to="/offers/new"
                search={{ universeId }}
                aria-label={`Create an offer for ${gameName}`}
              />
            }
          >
            Create offer
          </ButtonLink>
        </div>
        <p className="text-foreground/60 text-sm">
          Open a password-protected offer room to negotiate terms with the
          owner.
        </p>
      </div>

      <div className="mt-5">
        <ContactPanel universeId={universeId} gameName={gameName} />
      </div>
    </Card>
  )
}

function StatusButton({
  status,
  active,
  onClick,
}: {
  status: AcquisitionStatus
  active: boolean
  onClick: () => void
}) {
  const tone = ACQUISITION_STATUS_TONES[status]
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "focus-visible:ring-ring/50 group flex min-h-8 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm/5 outline-hidden transition-colors select-none focus-visible:ring-3",
        active
          ? cn(tonePillClass({ tone }), "border-transparent font-medium")
          : "border-border text-foreground/65 hover:text-foreground hover:bg-white/3"
      )}
    >
      <ToneDot tone={tone} className="size-2" />
      <span className="truncate">{ACQUISITION_STATUS_LABELS[status]}</span>
      {active && (
        <Icons.Check className="ml-auto size-3.5 shrink-0" aria-hidden />
      )}
    </button>
  )
}

function FolderChip({
  name,
  color,
  selected,
  pending,
  onToggle,
}: {
  name: string
  color: string
  selected: boolean
  pending: boolean
  onToggle: () => void
}) {
  const chipStyle: CssVarStyle = { "--folder-color": color }
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={selected}
      aria-busy={pending || undefined}
      onClick={onToggle}
      style={chipStyle}
      className={cn(
        "focus-visible:ring-ring/50 inline-flex min-h-6 max-w-44 items-center gap-1 rounded-full border px-2 py-1 text-xs/4 font-medium outline-hidden transition-colors select-none focus-visible:ring-3 disabled:opacity-60",
        selected
          ? "border-(--folder-color)/45 bg-(--folder-color)/20"
          : "border-border text-foreground/65 hover:text-foreground hover:bg-white/3"
      )}
    >
      <span
        className="size-2 shrink-0 rounded-full bg-(--folder-color)"
        aria-hidden
      />
      <span className="truncate">{name}</span>
    </button>
  )
}

function NoteForm({
  initialNote,
  pending,
  onSave,
}: {
  initialNote: string
  pending: boolean
  onSave: (note: string) => void
}) {
  const [noteValue, setNoteValue] = useState(initialNote)
  const dirty = noteValue.trim() !== initialNote.trim()

  return (
    <div className="relative">
      <Textarea
        aria-label="Notes"
        value={noteValue}
        onChange={(event) => setNoteValue(event.target.value)}
        placeholder="Deal context, contacts, valuation thoughts..."
        maxLength={NOTE_MAX_LENGTH}
        className="min-h-24 pb-10"
      />
      <div className="absolute right-2 bottom-2">
        <Button
          size="sm"
          icon={<Icons.Check aria-hidden />}
          loading={pending}
          disabled={!dirty}
          onClick={() => onSave(noteValue)}
        >
          Save
        </Button>
      </div>
    </div>
  )
}
