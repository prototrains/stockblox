import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { ROBLOX_AGGREGATE_UNIVERSE_ID } from "@shared/games"
import robloxBanner from "@web/assets/brand/roblox-banner.png?w=768&format=avif&as=img"
import robloxLogo from "@web/assets/brand/roblox-logo.svg"
import { GameContextMenu } from "@web/components/shared/game-actions"
import { GameBanner, GameIcon } from "@web/components/shared/game-visuals"
import { Sparkline } from "@web/components/shared/sparkline"
import { StatBlock } from "@web/components/shared/stat-block"
import { ToneDot } from "@web/components/shared/tone"
import { Card } from "@web/components/ui/card"
import type { GameCard as GameCardData } from "@web/features/games/queries"
import { WatchlistButton } from "@web/features/library/watchlist-button"
import { formatCompact, formatPercent } from "@web/lib/format"
import { Icons } from "@web/lib/icons"
import { cn, type CssVarStyle } from "@web/lib/utils"

interface GameCardProps {
  game: GameCardData
  footer?: ReactNode
}

export function GameCard({ game, footer }: GameCardProps) {
  const isPlatformCard = game.universeId === ROBLOX_AGGREGATE_UNIVERSE_ID
  const trendingUp = (game.ccuTrend ?? 0) >= 0
  const likePercent = Math.min(
    100,
    Math.max(0, Math.round(game.likeRatio * 100))
  )
  const likeBarStyle: CssVarStyle = { "--like-bar-width": `${likePercent}%` }
  const upVotes = formatCompact(game.upVotes)
  const downVotes = formatCompact(game.downVotes)
  const likeRatio = formatPercent(game.likeRatio, 0)

  const card = (
    <Card
      className={cn(
        "group/game has-[a:focus-visible]:ring-ring relative gap-0 py-0 transition-transform duration-200 ease-out hover:z-10 hover:scale-[1.025] has-[a:focus-visible]:z-10 has-[a:focus-visible]:ring-2",
        isPlatformCard &&
          "border-roblox/30 from-roblox/15 to-roblox/4 shadow-roblox/15 bg-linear-to-b shadow-[0_0_14px_-4px]"
      )}
    >
      <Link
        to="/games/$universeId"
        params={{ universeId: game.universeId }}
        aria-label={`${game.name} by ${game.creatorName}`}
        className="flex flex-col rounded-xl outline-hidden"
      >
        <GameBanner
          src={isPlatformCard ? robloxBanner.src : game.thumbnailUrl}
          fallbackSrc={game.iconUrl}
          className="h-28 rounded-b-none"
        >
          <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-md bg-black/70 px-2 py-1 text-xs text-white">
            <ToneDot tone="success" />
            <span className="tabular font-semibold">
              {formatCompact(game.playing)}
            </span>
          </div>
          <span className="text-2xs absolute right-2 bottom-2 max-w-[60%] truncate rounded-md bg-black/65 px-2 py-0.5 font-medium text-white/90 select-none">
            {game.genre || "Unsorted"}
          </span>
        </GameBanner>

        <div className="flex items-start gap-3 px-3.5">
          <GameIcon
            name={game.name}
            src={isPlatformCard ? robloxLogo : game.iconUrl}
            className="ring-surface -mt-7 size-14 shrink-0 text-lg ring-4"
          />
          <div className="min-w-0 flex-1 pt-2.5">
            <p className="truncate text-sm font-semibold">{game.name}</p>
            <p className="text-muted flex items-center gap-1 text-xs">
              <span className="min-w-0 truncate">
                <span className="select-none">by </span>
                {game.creatorName}
              </span>
              {game.creatorVerified && (
                <Icons.RobloxVerified
                  className="size-3.5 shrink-0"
                  aria-hidden
                />
              )}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5 px-3.5">
          <StatBlock
            size="xs"
            surface="muted"
            icon={Icons.Gamepad}
            label="Visits"
            value={formatCompact(game.visits)}
          />
          <StatBlock
            size="xs"
            surface="muted"
            icon={Icons.Star}
            label="Favorites"
            value={formatCompact(game.favoritedCount)}
          />
          <StatBlock
            size="xs"
            surface="muted"
            icon={Icons.Trophy}
            label="Peak CCU"
            value={formatCompact(game.peakCcu)}
          />
        </div>

        <div className="mt-2.5 px-3.5">
          <div className="flex items-center justify-between text-xs">
            <span
              className="tabular text-success flex items-center gap-1 font-medium"
              aria-label={`${upVotes} likes`}
            >
              <Icons.ThumbUp className="size-3.5" aria-hidden />
              {upVotes}
            </span>
            <span
              className="tabular text-muted font-semibold"
              aria-label={`${likeRatio} like ratio`}
            >
              {likeRatio}
            </span>
            <span
              className="tabular text-danger flex items-center gap-1 font-medium"
              aria-label={`${downVotes} dislikes`}
            >
              {downVotes}
              <Icons.ThumbDown className="size-3.5" aria-hidden />
            </span>
          </div>
          <div
            aria-hidden
            className="bg-danger/30 mt-1.5 h-1 overflow-hidden rounded-full"
          >
            <div
              style={likeBarStyle}
              className="bg-success h-full w-(--like-bar-width) rounded-full"
            />
          </div>
        </div>

        <div className="mt-3 border-t pt-2">
          <div className="flex items-center justify-between px-3.5">
            {game.ccuTrend === null ? (
              <span className="text-muted text-2xs font-semibold select-none">
                Not enough CCU history yet
              </span>
            ) : (
              <>
                <span
                  className={cn(
                    "tabular text-2xs flex items-center gap-0.5 font-semibold",
                    trendingUp ? "text-success" : "text-danger"
                  )}
                >
                  {trendingUp ? (
                    <Icons.TrendingUp className="size-3" aria-hidden />
                  ) : (
                    <Icons.TrendingDown className="size-3" aria-hidden />
                  )}
                  {trendingUp ? "+" : ""}
                  {game.ccuTrend.toFixed(0)}%
                </span>
                <span className="text-muted text-2xs font-semibold select-none">
                  CCU
                </span>
              </>
            )}
          </div>
          <div className="mt-1 h-11">
            <Sparkline data={game.ccuSpark} positive={trendingUp} />
          </div>
        </div>

        {footer}
      </Link>

      {!isPlatformCard && (
        <WatchlistButton
          universeId={game.universeId}
          gameName={game.name}
          className="absolute top-2 right-2"
        />
      )}
    </Card>
  )

  if (isPlatformCard) return card

  return (
    <GameContextMenu
      universeId={game.universeId}
      gameName={game.name}
      rootPlaceId={game.rootPlaceId}
    >
      {card}
    </GameContextMenu>
  )
}
