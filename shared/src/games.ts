export const ROBLOX_AGGREGATE_UNIVERSE_ID = 0

export const CREATOR_TYPES = ["User", "Group"] as const

export type CreatorType = (typeof CREATOR_TYPES)[number]

export type GameImageKind = "icon" | "banner"

export const CCU_RANGES = ["24h", "7d", "30d"] as const

export type CcuRange = (typeof CCU_RANGES)[number]

export const DEFAULT_CCU_RANGE: CcuRange = "7d"
