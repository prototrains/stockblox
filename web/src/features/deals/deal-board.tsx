import { Link } from "@tanstack/react-router"

import { ACQUISITION_STATUSES, type AcquisitionStatus } from "@shared/deals"
import { GameIcon } from "@web/components/shared/game-visuals"
import { ToneDot } from "@web/components/shared/tone"
import { Skeleton } from "@web/components/ui/skeleton"
import type { DealEntry } from "@web/features/deals/queries"
import {
  ACQUISITION_STATUS_LABELS,
  ACQUISITION_STATUS_TONES,
} from "@web/lib/display"
import { formatCompact } from "@web/lib/format"

export function DealBoard({ entries }: { entries: readonly DealEntry[] }) {
  const byStatus = new Map<AcquisitionStatus, DealEntry[]>(
    ACQUISITION_STATUSES.map((status) => [status, []])
  )
  for (const entry of entries) byStatus.get(entry.status)?.push(entry)

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {ACQUISITION_STATUSES.map((status) => (
        <StatusColumn
          key={status}
          status={status}
          entries={byStatus.get(status) ?? []}
        />
      ))}
    </div>
  )
}

export function DealBoardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {ACQUISITION_STATUSES.map((status) => (
        <Skeleton key={status} className="h-64 rounded-xl" />
      ))}
    </div>
  )
}

function StatusColumn({
  status,
  entries,
}: {
  status: AcquisitionStatus
  entries: readonly DealEntry[]
}) {
  return (
    <section
      aria-label={`${ACQUISITION_STATUS_LABELS[status]}: ${entries.length} games`}
      className="flex flex-col gap-2 rounded-xl bg-white/3 p-3"
    >
      <div className="flex items-center gap-2 px-1 select-none">
        <ToneDot tone={ACQUISITION_STATUS_TONES[status]} className="size-2" />
        <h2 className="text-sm font-semibold">
          {ACQUISITION_STATUS_LABELS[status]}
        </h2>
        <span className="text-muted tabular ml-auto text-xs">
          {entries.length}
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="text-muted px-1 py-4 text-center text-xs select-none">
          Nothing here yet
        </p>
      ) : (
        entries.map((entry) => (
          <DealCard key={entry.game.universeId} entry={entry} />
        ))
      )}
    </section>
  )
}

function DealCard({ entry }: { entry: DealEntry }) {
  return (
    <Link
      to="/games/$universeId"
      params={{ universeId: entry.game.universeId }}
      className="bg-surface focus-visible:ring-ring/50 flex items-center gap-2.5 rounded-lg border p-2 outline-hidden transition-[border-color,box-shadow] hover:border-white/25 focus-visible:ring-3"
    >
      <GameIcon
        name={entry.game.name}
        src={entry.game.iconUrl}
        className="size-9 shrink-0 text-xs"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{entry.game.name}</p>
        <p className="text-muted text-xs select-none">
          {formatCompact(entry.game.playing)} CCU
        </p>
      </div>
    </Link>
  )
}
