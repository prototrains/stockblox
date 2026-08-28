import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"

import { PageHeader } from "@web/components/shared/page-header"
import { PageShell } from "@web/components/shared/page-shell"
import { Skeleton } from "@web/components/ui/skeleton"
import { FolderFormDialog } from "@web/features/folders/folder-form-dialog"
import {
  FolderList,
  FolderListSkeleton,
  NewFolderButton,
} from "@web/features/folders/folder-list"
import {
  foldersQuery,
  useCreateFolder,
  type FolderInput,
} from "@web/features/folders/queries"

const PAGE_TITLE = "Folders"
const PAGE_DESCRIPTION = "Organize acquisition targets into named collections."

export const Route = createFileRoute("/_authed/folders/")({
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(foldersQuery()),
  pendingComponent: FoldersPending,
  component: FoldersPage,
})

function FoldersPage() {
  const { data } = useSuspenseQuery(foldersQuery())
  const createFolder = useCreateFolder()
  const [creating, setCreating] = useState(false)

  function handleCreate(values: FolderInput) {
    createFolder.mutate(values, {
      onSuccess: () => {
        toast.success("Folder created")
        setCreating(false)
      },
      onError: () => toast.error("Could not create the folder"),
    })
  }

  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <NewFolderButton onClick={() => setCreating(true)} />
      </PageHeader>

      <div className="mt-6 flex flex-col">
        <FolderList folders={data.items} onCreate={() => setCreating(true)} />
      </div>

      <FolderFormDialog
        open={creating}
        onOpenChange={setCreating}
        title="New folder"
        submitLabel="Create folder"
        pending={createFolder.isPending}
        onSubmit={handleCreate}
      />
    </PageShell>
  )
}

function FoldersPending() {
  return (
    <PageShell>
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <Skeleton className="h-7 w-28 rounded-lg" />
      </PageHeader>
      <div className="mt-6 flex flex-col">
        <FolderListSkeleton />
      </div>
    </PageShell>
  )
}
