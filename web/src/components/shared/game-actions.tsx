import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { toast } from "sonner"

import { ACQUISITION_STATUSES } from "@shared/deals"
import { Button } from "@web/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MenuCheckboxItem,
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
} from "@web/components/ui/menu"
import {
  gameFoldersQuery,
  useToggleFolderMembership,
} from "@web/features/folders/queries"
import { useGameAnnotationActions } from "@web/features/library/annotation-actions"
import { ToneDot } from "@web/components/shared/tone"
import {
  ACQUISITION_STATUS_LABELS,
  ACQUISITION_STATUS_TONES,
} from "@web/lib/display"
import { Icons } from "@web/lib/icons"
import { robloxGameUrl } from "@web/lib/roblox"

interface GameTarget {
  universeId: number
  gameName: string
  rootPlaceId: number
}

function GameMenuItems({ target }: { target: GameTarget }) {
  const actions = useGameAnnotationActions(target.universeId, target.gameName, {
    announceStatus: true,
  })
  const folders = useQuery(gameFoldersQuery(target.universeId))
  const toggleFolderMembership = useToggleFolderMembership()

  let folderItems: ReactNode
  if (folders.isPending) {
    folderItems = <MenuItem disabled>Loading folders...</MenuItem>
  } else if (folders.isError) {
    folderItems = <MenuItem disabled>Folders unavailable</MenuItem>
  } else if (folders.data.items.length === 0) {
    folderItems = <MenuItem disabled>No folders yet</MenuItem>
  } else {
    folderItems = folders.data.items.map((folder) => (
      <MenuCheckboxItem
        key={folder.id}
        checked={folder.hasGame}
        onCheckedChange={() =>
          toggleFolderMembership.mutate(
            {
              folderId: folder.id,
              universeId: target.universeId,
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
      >
        <span
          className="size-2.5 rounded-full"
          style={{ backgroundColor: folder.color }}
          aria-hidden
        />
        {folder.name}
      </MenuCheckboxItem>
    ))
  }

  return (
    <>
      <MenuItem onClick={() => actions.toggleWatch()}>
        {actions.isWatched ? (
          <Icons.BookmarkFilled aria-hidden />
        ) : (
          <Icons.Bookmark aria-hidden />
        )}
        {actions.isWatched ? "Remove from watchlist" : "Add to watchlist"}
      </MenuItem>
      <MenuItem onClick={() => actions.toggleIgnore()}>
        <Icons.EyeOff aria-hidden />
        {actions.isIgnored ? "Stop ignoring" : "Ignore"}
      </MenuItem>

      <MenuSeparator />

      <MenuSub>
        <MenuSubTrigger>
          <Icons.Target aria-hidden />
          Acquisition status
        </MenuSubTrigger>
        <MenuSubContent>
          {ACQUISITION_STATUSES.map((status) => (
            <MenuItem
              key={status}
              onClick={() =>
                actions.setStatus(actions.status === status ? null : status)
              }
            >
              <ToneDot
                tone={ACQUISITION_STATUS_TONES[status]}
                className="size-2"
              />
              {ACQUISITION_STATUS_LABELS[status]}
              {actions.status === status && (
                <Icons.Check className="ml-auto" aria-hidden />
              )}
            </MenuItem>
          ))}
        </MenuSubContent>
      </MenuSub>
      <MenuSub>
        <MenuSubTrigger>
          <Icons.Folder aria-hidden />
          Add to folder
        </MenuSubTrigger>
        <MenuSubContent>{folderItems}</MenuSubContent>
      </MenuSub>

      <MenuSeparator />

      <MenuItem
        render={
          <a
            href={robloxGameUrl(target.rootPlaceId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${target.gameName} on Roblox`}
          />
        }
      >
        <Icons.ExternalLink aria-hidden />
        Open on Roblox
      </MenuItem>
    </>
  )
}

interface GameContextMenuProps extends GameTarget {
  children: ReactNode
}

export function GameContextMenu({ children, ...target }: GameContextMenuProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <GameMenuItems target={target} />
      </ContextMenuContent>
    </ContextMenu>
  )
}

interface GameActionsButtonProps extends GameTarget {
  className?: string
}

export function GameActionsButton({
  className,
  ...target
}: GameActionsButtonProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="md"
            iconOnly
            aria-label={`More actions for ${target.gameName}`}
            className={className}
          />
        }
      >
        <Icons.Dots aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <GameMenuItems target={target} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
