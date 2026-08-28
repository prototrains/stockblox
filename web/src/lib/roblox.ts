import type { CreatorType } from "@shared/games"

export function gameInitials(name: string): string {
  const words = name
    .replaceAll(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0)
  const [first, second] = words
  if (first === undefined) return "?"
  if (second === undefined) return first.slice(0, 2).toUpperCase()
  return (first.slice(0, 1) + second.slice(0, 1)).toUpperCase()
}

export function robloxGameUrl(rootPlaceId: number): string {
  return `https://www.roblox.com/games/${rootPlaceId}`
}

export function robloxCreatorUrl(
  creatorType: CreatorType,
  creatorId: number,
  creatorName: string
): string {
  if (creatorType === "User") {
    return `https://www.roblox.com/users/${creatorId}/profile`
  }
  const name = creatorName.trim()
  const slug = name.length > 0 ? name : "community"
  return `https://www.roblox.com/communities/${creatorId}/${slug}#!/about`
}
