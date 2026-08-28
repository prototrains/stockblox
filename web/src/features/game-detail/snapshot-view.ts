import type {
  GameDetail,
  HistoricalGame,
  HistorySnapshot,
} from "@web/features/game-detail/queries"
import type { ApiError } from "@web/lib/api/errors"

export type SnapshotView =
  | { status: "live"; game: GameDetail; dayTs: null }
  | {
      status: "loading"
      dayKey: string
      game: GameDetail | null
      dayTs: number | null
    }
  | { status: "viewing"; dayKey: string; game: GameDetail; dayTs: number }
  | { status: "missing"; dayKey: string; game: null; dayTs: null }
  | { status: "failed"; dayKey: string; game: null; dayTs: null }

export type HistoricalSnapshotView = Exclude<SnapshotView, { status: "live" }>

interface SnapshotQuery {
  data: HistorySnapshot | undefined
  error: ApiError | null
  isPlaceholderData: boolean
}

function readableDescription(value: string | null): string | null {
  const trimmed = value === null ? "" : value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function mergeHistoricalSnapshot(
  liveGame: GameDetail,
  snapshot: HistoricalGame
): GameDetail {
  const totalVotes = snapshot.upVotes + snapshot.downVotes
  return {
    ...liveGame,
    name: snapshot.name,
    iconUrl: snapshot.archivedIconUrl ?? snapshot.iconUrl ?? liveGame.iconUrl,
    thumbnailUrl:
      snapshot.archivedThumbnailUrl ??
      snapshot.thumbnailUrl ??
      liveGame.thumbnailUrl,
    genre: snapshot.genre,
    primaryGenre: snapshot.primaryGenre,
    subgenre: snapshot.subgenre,
    vipServersAllowed: snapshot.vipServersAllowed,
    playing: snapshot.playing,
    visits: snapshot.visits,
    favoritedCount: snapshot.favoritedCount,
    maxPlayers: snapshot.maxPlayers,
    price: snapshot.price,
    gamePassCount: snapshot.gamePassCount,
    developerProductCount: snapshot.developerProductCount,
    upVotes: snapshot.upVotes,
    downVotes: snapshot.downVotes,
    creatorId: snapshot.creatorId,
    creatorName: snapshot.creatorName,
    creatorType: snapshot.creatorType,
    creatorVerified: snapshot.creatorVerified,
    updatedAt: snapshot.updatedAt,
    description:
      readableDescription(snapshot.description) ?? liveGame.description,
    likeRatio: totalVotes > 0 ? snapshot.upVotes / totalVotes : 0,
  }
}

export function resolveSnapshotView(
  dayKey: string | undefined,
  liveGame: GameDetail,
  snapshot: SnapshotQuery
): SnapshotView {
  if (dayKey === undefined) {
    return { status: "live", game: liveGame, dayTs: null }
  }
  const payload = snapshot.data
  if (payload === undefined) {
    return snapshot.error === null
      ? { status: "loading", dayKey, game: null, dayTs: null }
      : { status: "failed", dayKey, game: null, dayTs: null }
  }
  if (payload.status === "none") {
    return snapshot.isPlaceholderData
      ? { status: "loading", dayKey, game: null, dayTs: null }
      : { status: "missing", dayKey, game: null, dayTs: null }
  }
  const game = mergeHistoricalSnapshot(liveGame, payload.game)
  const dayTs = payload.game.dayTs
  return snapshot.isPlaceholderData
    ? { status: "loading", dayKey, game, dayTs }
    : { status: "viewing", dayKey, game, dayTs }
}
