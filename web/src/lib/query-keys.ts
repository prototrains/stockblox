import type { FilterSnapshot } from "@shared/filters"

const gameListKey = ["games", "list"] as const

const gameInsightKey = (universeId: number) =>
  ["games", "insight", universeId] as const

const gameFolderKey = ["me", "game-folders"] as const

export const queryKeys = {
  games: {
    lists: gameListKey,
    list: (filters: FilterSnapshot) => [...gameListKey, filters] as const,
    bestBuys: (tier: string) => ["games", "best-buys", tier] as const,
    detail: (universeId: number) => ["games", "detail", universeId] as const,
    ccu: (universeId: number, range: string) =>
      ["games", "ccu", universeId, range] as const,
    ccuCandles: (universeId: number) =>
      ["games", "ccu-candles", universeId] as const,
    series: (universeId: number) => ["games", "series", universeId] as const,
    score: (universeId: number) => ["games", "score", universeId] as const,
    portfolio: (universeId: number) =>
      ["games", "portfolio", universeId] as const,
    contact: (universeId: number) => ["games", "contact", universeId] as const,
    insights: gameInsightKey,
    insight: (universeId: number, kind: string) =>
      [...gameInsightKey(universeId), kind] as const,
    snapshotDates: (universeId: number) =>
      ["games", "snapshot-dates", universeId] as const,
    history: (universeId: number, dayKey: string | null) =>
      ["games", "history", universeId, dayKey] as const,
  },
  stats: ["stats"] as const,
  voice: {
    capabilities: ["voice", "capabilities"] as const,
  },
  genres: ["genres"] as const,
  me: {
    library: ["me", "library"] as const,
    watchlist: ["me", "watchlist"] as const,
    ignored: ["me", "ignored"] as const,
    deals: ["me", "deals"] as const,
    folders: ["me", "folders"] as const,
    folderGames: (folderId: number) =>
      ["me", "folder-games", folderId] as const,
    allGameFolders: gameFolderKey,
    gameFolders: (universeId: number) =>
      [...gameFolderKey, universeId] as const,
    presets: ["me", "presets"] as const,
    offers: ["me", "offers"] as const,
    avatarVersion: ["me", "avatar-version"] as const,
  },
  offers: {
    lookup: (publicId: string) => ["offers", "lookup", publicId] as const,
    detail: (publicId: string) => ["offers", "detail", publicId] as const,
  },
}
