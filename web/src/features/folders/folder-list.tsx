import { Link } from "@tanstack/react-router"

import { StateView } from "@web/components/shared/state-view"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import type { FolderSummary } from "@web/features/folders/queries"
import { formatCount } from "@web/lib/format"
import { Icons } from "@web/lib/icons"

const SKELETON_CARD_COUNT = 6

export function NewFolderButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" onClick={onClick}>
      <Icons.FolderPlus aria-hidden />
      New folder
    </Button>
  )
}

interface FolderListProps {
  folders: readonly FolderSummary[]
  onCreate: () => void
}

export function FolderList({ folders, onCreate }: FolderListProps) {
  if (folders.length === 0) {
    return (
      <StateView
        icon={Icons.Folder}
        title="No folders yet"
        description="Create folders to group games by theme, genre, or acquisition priority."
        action={<NewFolderButton onClick={onCreate} />}
      />
    )
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {folders.map((folder) => (
        <Link
          key={folder.id}
          to="/folders/$folderId"
          params={{ folderId: folder.id }}
          className="focus-visible:ring-ring/50 rounded-xl outline-hidden focus-visible:ring-3"
        >
          <Card
            size="sm"
            className="flex-row items-center gap-3 px-4 transition-[border-color,box-shadow] hover:border-white/25"
          >
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: folder.color }}
            >
              <Icons.Folder className="size-4.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{folder.name}</p>
              <p className="text-muted text-xs select-none">
                {formatCount(folder.count, "game")}
              </p>
            </div>
            <Icons.ChevronRight className="text-muted size-4" aria-hidden />
          </Card>
        </Link>
      ))}
    </div>
  )
}

export function FolderListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: SKELETON_CARD_COUNT }, (_unused, index) => (
        <Skeleton key={index} className="h-18 rounded-xl" />
      ))}
    </div>
  )
}
