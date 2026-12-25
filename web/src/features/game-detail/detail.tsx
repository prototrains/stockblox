import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { useState } from "react"

import { dayKeyFromEpochMs } from "@shared/time"
import { HOME_ROUTE } from "@web/app/home-route"
import { GameActionsButton } from "@web/components/shared/game-actions"
import { GameBanner, GameIcon } from "@web/components/shared/game-visuals"
import { PageBreadcrumb } from "@web/components/shared/page-breadcrumb"
import { PageShell } from "@web/components/shared/page-shell"
import { NoticeBanner, StaleBanner } from "@web/components/shared/state-view"
import { Button, ButtonLink } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@web/components/ui/dialog"
import { AiAnalysisPanel } from "@web/features/game-detail/ai-analysis-panel"
import { EstimatedAnalyticsPanel } from "@web/features/game-detail/analytics-panel"
import { CcuPanel } from "@web/features/game-detail/ccu-panel"
import { GrowthPanel } from "@web/features/game-detail/growth-panel"
import { HistoricalDatePicker } from "@web/features/game-detail/historical-date-picker"
import {
  BannerBadge,
  GameOverviewStats,
  InformationCard,
  type Fact,
} from "@web/features/game-detail/overview"
import {
  gameDetailQuery,
  historicalSnapshotQuery,
  snapshotDaysQuery,
  type CcuRange,
  type GameDetail,
} from "@web/features/game-detail/queries"
import { PortfolioPanel } from "@web/features/game-detail/portfolio-panel"
import { QuickReadPanel } from "@web/features/game-detail/quick-read-panel"
import { AcquisitionScorePanel } from "@web/features/game-detail/score-panel"
import {
  resolveSnapshotView,
  type HistoricalSnapshotView,
  type SnapshotView,
} from "@web/features/game-detail/snapshot-view"
import { WorkspacePanel } from "@web/features/game-detail/workspace-panel"
import { WatchlistButton } from "@web/features/library/watchlist-button"
import {
  formatDate,
  formatDayKey,
  formatFull,
  formatRelativeTime,
  MISSING_VALUE,
} from "@web/lib/format"
import { useNow } from "@web/lib/hooks/use-now"
import { Icons } from "@web/lib/icons"
import { robloxCreatorUrl, robloxGameUrl } from "@web/lib/roblox"
import { cn } from "@web/lib/utils"

const SNAPSHOT_NOTICE_LABELS = {
  loading: "Loading snapshot from",
  viewing: "Viewing snapshot from",
  missing: "No snapshot from",
  failed: "Could not load the snapshot from",
} satisfies Record<HistoricalSnapshotView["status"], string>

interface GameDetailViewProps {
  universeId: number
  range: CcuRange
  at: string | undefined
  onRangeChange: (range: CcuRange) => void
  onSnapshotDayChange: (dayKey: string | undefined) => void
}

export function GameDetailView({
  universeId,
  range,
  at,
  onRangeChange,
  onSnapshotDayChange,
}: GameDetailViewProps) {
  const detail = useSuspenseQuery(gameDetailQuery(universeId))
  const snapshotDays = useQuery(snapshotDaysQuery(universeId))
  const historical = useQuery(historicalSnapshotQuery(universeId, at ?? null))
  const now = useNow()

  const liveGame = detail.data
  const view = resolveSnapshotView(at, liveGame, historical)
  const isLive = view.status === "live"
  const isLoadingSnapshot = view.status === "loading"

  return (
    <>
      <div className="px-6 pt-6">
        <PageBreadcrumb
          to={HOME_ROUTE}
          parentLabel="Games"
          current={liveGame.name}
          trailing={
            <HistoricalDatePicker
              availableDays={snapshotDays.data ?? []}
              value={at}
              onChange={onSnapshotDayChange}
            />
          }
        />
      </div>
      <PageShell className="pt-0">
        {view.status !== "live" && (
          <SnapshotNoticeBanner
            view={view}
            onRetry={() => {
              void historical.refetch()
            }}
            onBackToLive={() => {
              onSnapshotDayChange(undefined)
            }}
          />
        )}

        {isLive && detail.error !== null && (
          <StaleBanner
            onRetry={() => {
              void detail.refetch()
            }}
          />
        )}

        <div className="flex flex-col gap-4 lg:flex-row">
          <div
            aria-busy={isLoadingSnapshot}
            className={cn(
              "flex min-w-0 flex-1 flex-col gap-4 transition-opacity duration-200",
              isLoadingSnapshot && "opacity-55"
            )}
          >
            <GameSummaryCard liveGame={liveGame} shownGame={view.game} />

            {isLive && (
              <>
                <CcuPanel
                  game={liveGame}
                  range={range}
                  onRangeChange={onRangeChange}
                />
                <GrowthPanel universeId={liveGame.universeId} />
                <AcquisitionScorePanel universeId={liveGame.universeId} />
                <QuickReadPanel game={liveGame} />
                <PortfolioPanel universeId={liveGame.universeId} />
                <EstimatedAnalyticsPanel universeId={liveGame.universeId} />
                <AiAnalysisPanel universeId={liveGame.universeId} />
              </>
            )}

            <InformationCard facts={gameFacts(liveGame, view, now)} />
          </div>

          <aside className="w-full lg:w-104 lg:shrink-0">
            <div className="lg:sticky lg:top-6">
              <WorkspacePanel
                universeId={liveGame.universeId}
                gameName={liveGame.name}
              />
            </div>
          </aside>
        </div>
      </PageShell>
    </>
  )
}

interface GameSummaryCardProps {
  liveGame: GameDetail
  shownGame: GameDetail | null
}

function GameSummaryCard({ liveGame, shownGame }: GameSummaryCardProps) {
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const now = useNow()
  const description = shownGame?.description ?? null
  const creatorUrl =
    shownGame === null
      ? null
      : robloxCreatorUrl(
          shownGame.creatorType,
          shownGame.creatorId,
          shownGame.creatorName
        )

  return (
    <Card className="gap-0 py-0">
      <GameBanner
        src={shownGame?.thumbnailUrl ?? liveGame.thumbnailUrl}
        fallbackSrc={shownGame?.iconUrl ?? liveGame.iconUrl}
        className="h-48"
      >
        {shownGame !== null && (
          <div className="absolute right-3 bottom-3 flex flex-wrap justify-end gap-1.5">
            <BannerBadge icon={Icons.Genre}>
              {shownGame.genre || "Unsorted"}
            </BannerBadge>
            <BannerBadge icon={Icons.Users}>
              {shownGame.maxPlayers} per server
            </BannerBadge>
            {shownGame.updatedAt !== null && (
              <BannerBadge icon={Icons.Clock}>
                Updated {formatRelativeTime(shownGame.updatedAt, now)}
              </BannerBadge>
            )}
          </div>
        )}
        <GameActionsButton
          universeId={liveGame.universeId}
          gameName={liveGame.name}
          rootPlaceId={liveGame.rootPlaceId}
          className="absolute top-3 right-3 border-transparent bg-black/65 text-white/90 hover:bg-black/80 hover:text-white"
        />
      </GameBanner>
      <div className="flex flex-col gap-4 px-6 pb-5 sm:flex-row">
        <GameIcon
          name={liveGame.name}
          src={shownGame?.iconUrl ?? liveGame.iconUrl}
          className="ring-surface -mt-14 size-28 shrink-0 text-3xl ring-4"
        />
        <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-4 pt-1 sm:flex-nowrap sm:pt-4">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">
              {shownGame?.name ?? liveGame.name}
            </h1>
            <p className="text-muted mt-1 flex items-center gap-1 text-sm">
              <span className="select-none">by</span>
              {shownGame === null || creatorUrl === null ? (
                <span className="text-foreground font-medium">
                  {MISSING_VALUE}
                </span>
              ) : (
                <>
                  <a
                    href={creatorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground hover:text-link focus-visible:ring-ring/50 min-w-0 truncate rounded-sm font-medium outline-hidden transition-colors focus-visible:ring-3"
                  >
                    {shownGame.creatorType === "User"
                      ? `@${shownGame.creatorName}`
                      : shownGame.creatorName}
                  </a>
                  {shownGame.creatorVerified && (
                    <>
                      <Icons.RobloxVerified
                        className="size-4 shrink-0"
                        aria-hidden
                      />
                      <span className="sr-only">
                        {shownGame.creatorType === "Group"
                          ? "Verified group"
                          : "Verified creator"}
                      </span>
                    </>
                  )}
                </>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <WatchlistButton
              universeId={liveGame.universeId}
              gameName={liveGame.name}
              variant="inline"
            />
            <ButtonLink
              icon={<Icons.ExternalLink aria-hidden />}
              render={
                <a
                  href={robloxGameUrl(liveGame.rootPlaceId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${liveGame.name} on Roblox`}
                />
              }
            >
              Open on Roblox
            </ButtonLink>
          </div>
        </div>
      </div>
      {liveGame.description !== null && (
        <>
          <button
            type="button"
            disabled={description === null}
            onClick={() => setDescriptionOpen(true)}
            className="text-muted hover:text-foreground focus-visible:ring-ring/50 mx-6 -mt-2 mb-4 block truncate rounded-sm text-left text-sm outline-hidden transition-colors focus-visible:ring-3"
          >
            {description ?? MISSING_VALUE}
          </button>
          <Dialog open={descriptionOpen} onOpenChange={setDescriptionOpen}>
            <DialogContent className="sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>About this game</DialogTitle>
              </DialogHeader>
              <p className="max-h-[60vh] overflow-y-auto text-sm leading-relaxed whitespace-pre-line">
                {description ?? MISSING_VALUE}
              </p>
            </DialogContent>
          </Dialog>
        </>
      )}
      <GameOverviewStats game={shownGame} />
    </Card>
  )
}

function subgenreLabel(game: GameDetail | null): string {
  if (game === null) return MISSING_VALUE
  const parts = [game.primaryGenre, game.subgenre].filter(
    (part) => part !== null
  )
  return parts.length > 0 ? parts.join(" / ") : MISSING_VALUE
}

function vipServerLabel(game: GameDetail | null): string {
  const allowed = game?.vipServersAllowed
  if (allowed === null || allowed === undefined) return MISSING_VALUE
  return allowed ? "Allowed" : "Not allowed"
}

function priceLabel(game: GameDetail | null): string {
  if (game === null) return MISSING_VALUE
  return game.price === null ? "Free" : `${formatFull(game.price)} Robux`
}

function gameFacts(
  liveGame: GameDetail,
  view: SnapshotView,
  now: number
): Fact[] {
  const game = view.game
  const isLive = view.status === "live"

  return [
    {
      icon: Icons.Hash,
      label: "Universe ID",
      value: String(liveGame.universeId),
    },
    {
      icon: Icons.Hash,
      label: "Root place ID",
      value: String(liveGame.rootPlaceId),
    },
    {
      icon: Icons.User,
      label: "Creator",
      value: game?.creatorName ?? MISSING_VALUE,
    },
    {
      icon: Icons.Hash,
      label: "Creator ID",
      value: game === null ? MISSING_VALUE : String(game.creatorId),
    },
    {
      icon: Icons.Users,
      label: "Creator type",
      value: game?.creatorType ?? MISSING_VALUE,
    },
    { icon: Icons.Genre, label: "Subgenres", value: subgenreLabel(game) },
    {
      icon: Icons.CalendarPlus,
      label: "Created",
      value: formatDate(liveGame.createdAt),
    },
    {
      icon: Icons.Clock,
      label: "Last updated",
      value: formatDate(game?.updatedAt),
    },
    { icon: Icons.CreditCard, label: "Price", value: priceLabel(game) },
    {
      icon: Icons.Users,
      label: "Server capacity",
      value: game === null ? MISSING_VALUE : `${game.maxPlayers} players`,
    },
    { icon: Icons.Lock, label: "VIP servers", value: vipServerLabel(game) },
    {
      icon: Icons.Key,
      label: "Game passes",
      value: formatFull(game?.gamePassCount),
    },
    {
      icon: Icons.Gamepad,
      label: "Developer products",
      value: formatFull(game?.developerProductCount),
    },
    { icon: Icons.ThumbUp, label: "Likes", value: formatFull(game?.upVotes) },
    {
      icon: Icons.ThumbDown,
      label: "Dislikes",
      value: formatFull(game?.downVotes),
    },
    {
      icon: Icons.Star,
      label: "Favorites",
      value: formatFull(game?.favoritedCount),
    },
    {
      icon: Icons.EyeFilled,
      label: "Visits",
      value: formatFull(game?.visits),
    },
    {
      icon: Icons.Chart,
      label: "Peak CCU",
      value: isLive ? formatFull(liveGame.peakCcu) : MISSING_VALUE,
    },
    {
      icon: Icons.Search,
      label: "First indexed",
      value: formatDate(liveGame.firstPopulatedAt),
    },
    isLive
      ? {
          icon: Icons.Refresh,
          label: "Last refreshed",
          value: formatRelativeTime(liveGame.lastRefreshedAt, now),
        }
      : {
          icon: Icons.Clock,
          label: "Snapshot day",
          value:
            view.dayTs === null
              ? MISSING_VALUE
              : formatDayKey(dayKeyFromEpochMs(view.dayTs)),
        },
  ]
}

interface SnapshotNoticeBannerProps {
  view: HistoricalSnapshotView
  onRetry: () => void
  onBackToLive: () => void
}

function SnapshotNoticeBanner({
  view,
  onRetry,
  onBackToLive,
}: SnapshotNoticeBannerProps) {
  const dayLabel =
    view.status === "viewing"
      ? formatDayKey(dayKeyFromEpochMs(view.dayTs))
      : formatDayKey(view.dayKey)

  return (
    <NoticeBanner
      icon={view.status === "failed" ? Icons.Alert : Icons.Clock}
      action={
        <div className="ml-auto flex items-center gap-1">
          {view.status === "failed" && (
            <Button variant="ghost" size="sm" onClick={onRetry}>
              Try again
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onBackToLive}>
            <Icons.Refresh aria-hidden /> Back to live
          </Button>
        </div>
      }
    >
      {SNAPSHOT_NOTICE_LABELS[view.status]}{" "}
      <span className="font-semibold">{dayLabel}</span>
    </NoticeBanner>
  )
}
