import { toast } from "sonner"

import type { AcquisitionStatus } from "@shared/deals"
import {
  useGameAnnotation,
  useSetStatus,
  useToggleIgnore,
  useToggleWatch,
} from "@web/features/library/queries"
import { ACQUISITION_STATUS_LABELS } from "@web/lib/display"

function watchlistFeedback(gameName: string) {
  return {
    onSuccess: ({ watched }: { watched: boolean }) => {
      if (watched) {
        toast.success("Added to watchlist", { description: gameName })
      } else {
        toast("Removed from watchlist", { description: gameName })
      }
    },
    onError: () => toast.error("Could not update your watchlist"),
  }
}

export function useWatchToggle(universeId: number, gameName: string) {
  const { isWatched } = useGameAnnotation(universeId)
  const toggleWatch = useToggleWatch(watchlistFeedback(gameName))

  return {
    isWatched,
    isPending: toggleWatch.isPending,
    toggle: () => {
      toggleWatch.mutate({ universeId, watched: !isWatched })
    },
  }
}

export function useGameAnnotationActions(
  universeId: number,
  gameName: string,
  options: { announceStatus: boolean }
) {
  const annotation = useGameAnnotation(universeId)
  const toggleWatch = useToggleWatch(watchlistFeedback(gameName))
  const toggleIgnore = useToggleIgnore({
    onSuccess: ({ ignored }) => {
      toast(ignored ? "Ignored" : "No longer ignored", {
        description: gameName,
      })
    },
    onError: () => toast.error("Could not update this game"),
  })
  const setStatus = useSetStatus({
    onSuccess: ({ status }) => {
      if (!options.announceStatus) return
      toast(
        status === null
          ? "Acquisition status cleared"
          : `Marked as ${ACQUISITION_STATUS_LABELS[status]}`,
        { description: gameName }
      )
    },
    onError: () => toast.error("Could not update the status"),
  })

  return {
    ...annotation,
    toggleWatch: () => {
      toggleWatch.mutate({ universeId, watched: !annotation.isWatched })
    },
    toggleIgnore: () => {
      toggleIgnore.mutate({ universeId, ignored: !annotation.isIgnored })
    },
    setStatus: (status: AcquisitionStatus | null) => {
      setStatus.mutate({ universeId, status })
    },
  }
}
