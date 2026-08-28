import {
  createFileRoute,
  Link,
  type ErrorComponentProps,
} from "@tanstack/react-router"

import { BackLink } from "@web/components/shared/page-breadcrumb"
import { PageShell } from "@web/components/shared/page-shell"
import { StateView } from "@web/components/shared/state-view"
import { RouteError } from "@web/components/shell/route-error"
import { ButtonLink } from "@web/components/ui/button"
import {
  FolderDetail,
  FolderDetailSkeleton,
} from "@web/features/folders/folder-detail"
import { folderGamesQuery } from "@web/features/folders/queries"
import { ApiError } from "@web/lib/api/errors"
import { Icons } from "@web/lib/icons"

export const Route = createFileRoute("/_authed/folders/$folderId")({
  params: {
    parse: (rawParams) => {
      const folderId = Number(rawParams.folderId)
      return Number.isInteger(folderId) && folderId > 0 ? { folderId } : false
    },
    stringify: ({ folderId }) => ({ folderId: String(folderId) }),
  },
  loader: ({ context: { queryClient }, params }) =>
    queryClient.ensureQueryData(folderGamesQuery(params.folderId)),
  pendingComponent: FolderDetailPending,
  errorComponent: FolderDetailError,
  component: FolderDetailPage,
})

function FolderDetailPage() {
  const { folderId } = Route.useParams()

  return (
    <PageShell>
      <BackLink to="/folders" label="Folders" />
      <FolderDetail folderId={folderId} />
    </PageShell>
  )
}

function FolderDetailPending() {
  return (
    <PageShell>
      <BackLink to="/folders" label="Folders" />
      <FolderDetailSkeleton />
    </PageShell>
  )
}

function FolderDetailError({ error, reset }: ErrorComponentProps) {
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return (
      <PageShell>
        <StateView
          icon={Icons.Folder}
          headingLevel={1}
          title="Folder not found"
          description="This folder does not exist or has been deleted."
          action={
            <ButtonLink
              size="sm"
              icon={<Icons.ArrowLeft aria-hidden />}
              render={<Link to="/folders" />}
            >
              Back to folders
            </ButtonLink>
          }
        />
      </PageShell>
    )
  }

  return <RouteError error={error} reset={reset} />
}
