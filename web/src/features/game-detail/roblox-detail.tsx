import { useQuery, useSuspenseQuery } from "@tanstack/react-query"

import { ROBLOX_AGGREGATE_UNIVERSE_ID } from "@shared/games"
import { HOME_ROUTE } from "@web/app/home-route"
import robloxBanner from "@web/assets/brand/roblox-banner.png?w=1280;1920&format=avif&as=img"
import robloxLogo from "@web/assets/brand/roblox-logo.svg"
import { GameBanner, GameIcon } from "@web/components/shared/game-visuals"
import { PageBreadcrumb } from "@web/components/shared/page-breadcrumb"
import { PageShell } from "@web/components/shared/page-shell"
import { ButtonLink } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { CcuPanel } from "@web/features/game-detail/ccu-panel"
import {
  BannerBadge,
  GameOverviewStats,
  InformationCard,
  type Fact,
} from "@web/features/game-detail/overview"
import {
  gameDetailQuery,
  type CcuRange,
} from "@web/features/game-detail/queries"
import { dashboardStatsQuery } from "@web/features/stats/queries"
import { formatCompact, formatDate, formatFull } from "@web/lib/format"
import { Icons } from "@web/lib/icons"

const ROBLOX_HOME_URL = "https://www.roblox.com"

interface RobloxDetailViewProps {
  range: CcuRange
  onRangeChange: (range: CcuRange) => void
}

export function RobloxDetailView({
  range,
  onRangeChange,
}: RobloxDetailViewProps) {
  const detail = useSuspenseQuery(gameDetailQuery(ROBLOX_AGGREGATE_UNIVERSE_ID))
  const stats = useQuery(dashboardStatsQuery)
  const game = detail.data

  const facts: Fact[] = []
  if (stats.data !== undefined) {
    facts.push({
      icon: Icons.Gamepad,
      label: "Games indexed",
      value: `${formatCompact(stats.data.indexed)}+`,
    })
  }
  facts.push(
    { icon: Icons.ThumbUp, label: "Likes", value: formatFull(game.upVotes) },
    {
      icon: Icons.ThumbDown,
      label: "Dislikes",
      value: formatFull(game.downVotes),
    }
  )
  if (game.createdAt !== null) {
    facts.push({
      icon: Icons.CalendarPlus,
      label: "Launched",
      value: formatDate(game.createdAt),
    })
  }

  return (
    <>
      <div className="px-6 pt-6">
        <PageBreadcrumb to={HOME_ROUTE} parentLabel="Games" current="Roblox" />
      </div>
      <PageShell className="pt-0">
        <div className="mx-auto flex w-full flex-col gap-4 lg:max-w-[calc(100%-27rem)]">
          <Card className="gap-0 py-0">
            <GameBanner src={robloxBanner.src} className="h-48">
              <div className="absolute right-3 bottom-3 flex flex-wrap justify-end gap-1.5">
                <BannerBadge icon={Icons.Genre}>Platform</BannerBadge>
                <BannerBadge icon={Icons.Bolt}>Live totals</BannerBadge>
              </div>
            </GameBanner>
            <div className="flex flex-col gap-4 px-6 pb-5 sm:flex-row">
              <GameIcon
                name={game.name}
                src={robloxLogo}
                className="ring-surface -mt-14 size-28 shrink-0 text-3xl ring-4"
              />
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-4 pt-1 sm:flex-nowrap sm:pt-4">
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-xl font-bold">{game.name}</h1>
                  <p className="text-muted mt-1 flex items-center gap-1 text-sm">
                    <span className="select-none">by</span>
                    <span className="text-foreground font-medium">
                      {game.creatorName}
                    </span>
                    <Icons.RobloxVerified
                      className="size-4 shrink-0"
                      aria-hidden
                    />
                    <span className="sr-only">Verified platform</span>
                  </p>
                </div>
                <ButtonLink
                  icon={<Icons.ExternalLink aria-hidden />}
                  render={
                    <a
                      href={ROBLOX_HOME_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open roblox.com"
                    />
                  }
                >
                  Open roblox.com
                </ButtonLink>
              </div>
            </div>
            {game.description !== null && (
              <p className="text-muted mx-6 -mt-2 mb-4 text-sm">
                {game.description}
              </p>
            )}
            <GameOverviewStats game={game} />
          </Card>

          <CcuPanel game={game} range={range} onRangeChange={onRangeChange} />

          <InformationCard facts={facts} />
        </div>
      </PageShell>
    </>
  )
}
