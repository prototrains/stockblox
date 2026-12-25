import { useQuery } from "@tanstack/react-query"

import { QueryView } from "@web/components/shared/query-view"
import { Card } from "@web/components/ui/card"
import { Skeleton } from "@web/components/ui/skeleton"
import {
  BulletList,
  InsightCard,
  InsightSection,
} from "@web/features/game-detail/insight-cards"
import {
  gameScoreQuery,
  type GameDetail,
} from "@web/features/game-detail/queries"
import { quickReadOf } from "@web/features/game-detail/quick-read"
import { Icons } from "@web/lib/icons"

export function QuickReadPanel({ game }: { game: GameDetail }) {
  const score = useQuery(gameScoreQuery(game.universeId))

  return (
    <QueryView
      query={score}
      loading={<Skeleton className="h-72 w-full rounded-xl" />}
    >
      {(data) => {
        const read = quickReadOf(game, data)
        return (
          <Card className="gap-0 p-5">
            <h2 className="text-lg font-semibold select-none">Quick read</h2>
            <p className="mt-2 text-sm leading-relaxed">
              <span className="font-semibold">{read.verdict}</span>{" "}
              <span className="text-muted">{read.valuation}</span>
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <InsightCard
                title="Going for it"
                items={read.strengths}
                tone="success"
                icon={Icons.Check}
              />
              <InsightCard
                title="Watch out for"
                items={read.concerns}
                tone="warning"
                icon={Icons.Alert}
              />
            </div>
            <div className="mt-3">
              <InsightSection title="Ask the seller">
                <BulletList items={read.questions} tone="neutral" />
              </InsightSection>
            </div>
          </Card>
        )
      }}
    </QueryView>
  )
}
