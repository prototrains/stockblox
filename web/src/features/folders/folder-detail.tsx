import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"

import { HOME_ROUTE } from "@web/app/home-route"
import {
  GameCardGrid,
  GameCardGridSkeleton,
} from "@web/components/shared/game-grid"
import { StateView } from "@web/components/shared/state-view"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@web/components/ui/alert-dialog"
import { Button, ButtonLink } from "@web/components/ui/button"
import { Skeleton } from "@web/components/ui/skeleton"
import { FolderFormDialog } from "@web/features/folders/folder-form-dialog"
import {
  folderGamesQuery,
  useDeleteFolder,
  useUpdateFolder,
  type FolderInput,
  type FolderMeta,
} from "@web/features/folders/queries"
import { formatCount } from "@web/lib/format"
import { Icons } from "@web/lib/icons"

const SKELETON_CARD_COUNT = 4

export function FolderDetail({ folderId }: { folderId: number }) {
  const { data } = useSuspenseQuery(folderGamesQuery(folderId))
  const { folder, games } = data

  return (
    <div className="mt-4 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: folder.color }}
          >
            <Icons.Folder className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight select-none">
              {folder.name}
            </h1>
            <p className="text-muted text-sm select-none">
              {formatCount(folder.count, "game")}
            </p>
          </div>
        </div>
        <FolderActions folder={folder} />
      </div>

      <div className="mt-6 flex flex-col">
        {games.length === 0 ? (
          <StateView
            icon={Icons.Folder}
            title="This folder is empty"
            description="Open any game and add it to this folder from its detail page."
            action={
              <ButtonLink
                size="sm"
                icon={<Icons.Gamepad aria-hidden />}
                render={<Link to={HOME_ROUTE} />}
              >
                Browse games
              </ButtonLink>
            }
          />
        ) : (
          <GameCardGrid games={games} />
        )}
      </div>
    </div>
  )
}

export function FolderDetailSkeleton() {
  return (
    <div className="mt-4 flex flex-col">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-lg" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-6 w-44 rounded-md" />
          <Skeleton className="h-4 w-20 rounded-md" />
        </div>
      </div>
      <div className="mt-6 flex flex-col">
        <GameCardGridSkeleton count={SKELETON_CARD_COUNT} />
      </div>
    </div>
  )
}

function FolderActions({ folder }: { folder: FolderMeta }) {
  const navigate = useNavigate()
  const updateFolder = useUpdateFolder()
  const deleteFolder = useDeleteFolder()
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)

  function handleRename(values: FolderInput) {
    updateFolder.mutate(
      { folderId: folder.id, ...values },
      {
        onSuccess: () => {
          toast.success("Folder updated")
          setRenaming(false)
        },
        onError: () => toast.error("Could not update the folder"),
      }
    )
  }

  function handleDelete() {
    deleteFolder.mutate(folder.id, {
      onSuccess: () => {
        toast.success("Folder deleted")
        void navigate({ to: "/folders" })
      },
      onError: () => toast.error("Could not delete the folder"),
    })
  }

  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => setRenaming(true)}>
        <Icons.Edit aria-hidden />
        Rename
      </Button>
      <Button
        variant="destructive"
        size="sm"
        onClick={() => setConfirming(true)}
      >
        <Icons.Trash aria-hidden />
        Delete
      </Button>

      <FolderFormDialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename folder"
        submitLabel="Save changes"
        folder={folder}
        pending={updateFolder.isPending}
        onSubmit={handleRename}
      />

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete folder</AlertDialogTitle>
            <AlertDialogDescription>
              {`"${folder.name}" will be removed. The games inside it are not deleted.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              size="sm"
              loading={deleteFolder.isPending}
              onClick={handleDelete}
            >
              Delete folder
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
