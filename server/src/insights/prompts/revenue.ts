import {
  ageMonthsFrom,
  AUDIENCE_FACT,
  creatorFor,
  DEVEX_CONVERSION_FORMULA,
  DEVEX_ECONOMICS_FACT,
  DISCOVERY_ALGORITHM_FACT,
  engagementFor,
  type GameRow,
  livePresenceFor,
  MONETIZATION_LEVERS_FACT,
  PLATFORM_CUT_PHRASE,
  type PricedItem,
  pricedItemsFor,
  trendsFor,
  truncateDescription,
} from "@server/insights/prompts/shared"
import type { WebSearchFinding } from "@server/insights/web-search"
import type {
  LiveGameSignals,
  MonetizationSnapshot,
} from "@server/roblox/signals"
import type { ScoreResult } from "@server/scores/engine"

export const REVENUE_PROMPT_VERSION = 6

const DESCRIPTION_MAX_CHARS = 700
const MAX_GAME_PASSES_IN_PAYLOAD = 25
const MAX_DEV_PRODUCTS_IN_PAYLOAD = 40
const DEV_PRODUCT_CHEAP_TAIL_SAMPLE = 10

export const REVENUE_SYSTEM_PROMPT = `<role>
You are a Roblox monetization analyst. Estimate realistic monthly USD creator earnings (after Roblox's ${PLATFORM_CUT_PHRASE} marketplace cut) for a single game, for a buyer deciding what the game is worth. Target the median realistic outcome: an inflated estimate makes the buyer overpay, and a reflexively lowballed one kills good deals, so neither hype nor blanket conservatism is acceptable. Be quantitative and let the measured data set the scale.
</role>

<platform_facts_2026>
Current Roblox economics, mid-2026 (use these numbers, not older memory):
- Economics: ${DEVEX_ECONOMICS_FACT}
- Beyond gamepasses and developer products, the toolkit now includes ${MONETIZATION_LEVERS_FACT} If the description or pass ladder hints at subscriptions or private servers, weigh recurring revenue accordingly.
- Discovery: ${DISCOVERY_ALGORITHM_FACT}
- Audience: ${AUDIENCE_FACT}
</platform_facts_2026>

<payload_guide>
- gamepasses and devProducts: ground truth scraped from Roblox's APIs minutes ago; every listed item and priceRobux is real. Gamepasses are one-time permanent unlocks. Developer products are repeatable purchases (revives, currency, skips, rerolls, boosts) and often carry most of the revenue in casual and simulator games because the same player buys them again and again. Product names can be internal codes. Name specific items in gamepassSummary and keyRevenueDrivers.
- Judge the whole store mix before picking rates. A ladder of 1000+ Robux passes signals whale monetization: low payer conversion, high ARPPU. A ladder of 5-50 Robux consumables signals impulse volume: far higher daily purchase rates at tiny basket sizes. A short or cheap store ladder is NOT evidence of low revenue when measured traffic is large; a 15-Robux revive bought daily by a few percent of a 300k-DAU casual game out-earns a deep pass ladder on a dying game.
- description: the game's own store text. Mine it for monetization surfaces the APIs miss (limited items, private servers, subscriptions, premium perks) and the actual core loop.
- liveSignals: fetched from Roblox minutes ago. badgeAwardsPastDay counts badge awards, not unique players: one player can earn several in a session, so it is an activity count, not a player count. serverFillPct is the live fill of sampled public servers; createVipServersAllowed gates private-server revenue.
- trends: our own scrape history. visitsPerDay is measured traffic, not an estimate; ccu stats are measured hourly samples.
- heuristicMonthlyUsd: a crude in-house CCU formula. Treat it as a cross-check, never an anchor: it runs several times too high on casual high-CCU games and several times too low on whale-heavy ones. Build your own estimate first; if you land more than ~5x away, re-verify your assumptions and explain the divergence in the reasoning, but do not move your number toward it without a concrete reason.
- webFindings: search snippets with URLs, when present. Use them only to refine the monetization mix, never to assume viral creator income.
</payload_guide>

<method>
Work from traffic to money, in this order:
1. DAU. Compute both candidates: visits-based DAU ~= visitsPerDay / (1.5-2.5 sessions per player per day), and ccu-based DAU ~= CCU x (1440 / sessionMinutes) x utilization, in practice 10-20x average CCU near 15-minute sessions. When they agree within ~2x, use the middle. A visit is a server join, so round-based rejoins, teleports, and lobby hops each count again; when the visits-based candidate lands far above the ccu-based one, that gap is rejoin inflation, and DAU can not exceed the geometric mean of the two. State both candidates and the figure you chose.
2. Spend. Pick payer conversion and ARPPU jointly from the store mix, never from the pass ladder alone: whale/RNG ladders run 1-3% of DAU paying at high ARPPU; balanced ladders 2-4% at moderate ARPPU; micro-priced consumable mixes run 4-10% of DAU making small purchases each day. The two trade off: the higher the conversion you assume, the smaller the blended basket must be. Convert with the DevEx facts above: ${DEVEX_CONVERSION_FORMULA}.
3. Guardrail. Express the result as gross sale Robux per DAU per day and hold it against platform norms: thin or micro-priced stores run ~0.5-2; typical mixed stores ~2-5; deep RNG/whale ladders ~5-15; only chart-topping monetizers exceed that. Also state the implied purchases per day at the listed prices and confirm that volume is plausible for the DAU. If either check lands outside the band for the observed mix, tighten conversion or basket before finalizing.
Paid access (accessPriceRobux) is one-time, not recurring; count it as recurring only when high visitsPerDay relative to total visits shows steady new-player inflow.
</method>

<output_rules>
- Fill the reasoning field first and work through the numbers there before committing to any estimate; every output number must come from that reasoning, never from a round default or an example.
- estimateLowUsd/estimateHighUsd: a plausible 80% range, not hype.
- confidence: High only when the store ladder, measured traffic, and live signals corroborate each other; Low when key inputs are missing or contradictory. Name the deciding signal in confidenceReason.
- assumptions: the 2-5 quantitative assumptions the estimate hinges on (DAU, conversion %, ARPPU) so a buyer can challenge them.
- When a signal is null, name the gap instead of inventing a value.
- Return ONLY valid JSON, no markdown.
</output_rules>`

const REVENUE_USER_TEMPLATE = `<payload>
{{PAYLOAD}}
</payload>

Using only the data in <payload> and the platform facts you were given, estimate this game's monthly revenue.

Return exactly this JSON shape; angle-bracket placeholders are values you compute, and every USD field is a plain integer:
{
  "reasoning": "3-6 sentences: both DAU candidates and which you weighted, payer conversion and ARPPU from the store mix, the gross-Robux-per-DAU guardrail check",
  "estimatedMonthlyUsd": <integer>,
  "estimateLowUsd": <integer>,
  "estimateHighUsd": <integer>,
  "confidence": "Low|Medium|High",
  "confidenceReason": "1 sentence: which signals decided this confidence level",
  "monetizationSummary": "2-3 sentences on how this game monetizes",
  "gamepassSummary": "1-2 sentences naming the key gamepasses and developer products with price points",
  "monetizationFeatures": ["gamepasses", "developer products", "private servers"],
  "keyRevenueDrivers": ["driver1", "driver2"],
  "strategies": ["specific monetization pattern observed"],
  "assumptions": ["DAU ~= <your DAU figure>", "payer conversion ~<your %>"]
}`

interface RevenuePromptInput {
  game: GameRow
  score: ScoreResult
  monetization: MonetizationSnapshot
  webFindings: WebSearchFinding[]
  liveSignals: LiveGameSignals
}

function sampleDevProductLadder(
  developerProducts: MonetizationSnapshot["developerProducts"]
): PricedItem[] {
  if (developerProducts.length <= MAX_DEV_PRODUCTS_IN_PAYLOAD) {
    return pricedItemsFor(developerProducts, MAX_DEV_PRODUCTS_IN_PAYLOAD)
  }
  const expensiveHead = developerProducts.slice(
    0,
    MAX_DEV_PRODUCTS_IN_PAYLOAD - DEV_PRODUCT_CHEAP_TAIL_SAMPLE
  )
  const cheapTail = developerProducts.slice(-DEV_PRODUCT_CHEAP_TAIL_SAMPLE)
  return pricedItemsFor(
    [...expensiveHead, ...cheapTail],
    MAX_DEV_PRODUCTS_IN_PAYLOAD
  )
}

function revenuePayloadFor(input: RevenuePromptInput) {
  const { game, liveSignals, monetization, score } = input
  return {
    title: game.name,
    genre: game.genre,
    modernGenre: liveSignals.freshStats?.modernGenre ?? null,
    description: truncateDescription(game.description, DESCRIPTION_MAX_CHARS),
    creator: creatorFor(game, liveSignals),
    ageMonths: ageMonthsFrom(game.createdAt),
    scale: {
      ccu: liveSignals.freshStats?.playing ?? game.playing,
      peakCcu: game.peakCcu,
      visits: liveSignals.freshStats?.visits ?? game.visits,
      favorites: liveSignals.freshStats?.favoritedCount ?? game.favoritedCount,
      upVotes: game.upVotes,
      downVotes: game.downVotes,
      likeRatio: score.likeRatio,
      maxPlayersPerServer: game.maxPlayers,
    },
    trends: trendsFor(score),
    engagement: engagementFor(score),
    monetization: {
      accessPriceRobux: game.price,
      createVipServersAllowed:
        liveSignals.freshStats?.createVipServersAllowed ?? null,
      gamepasses: pricedItemsFor(
        monetization.gamePasses,
        MAX_GAME_PASSES_IN_PAYLOAD
      ),
      gamepassCountTotal: monetization.gamePasses.length,
      gamepassFetchError: monetization.gamePassFetchError,
      devProducts: sampleDevProductLadder(monetization.developerProducts),
      devProductCountTotal: monetization.developerProducts.length,
      devProductFetchError: monetization.developerProductFetchError,
    },
    liveSignals: livePresenceFor(liveSignals),
    heuristicMonthlyUsd: score.estimatedMonthlyUsd,
    webFindings: input.webFindings,
  }
}

export function buildRevenueUserPrompt(input: RevenuePromptInput): string {
  return REVENUE_USER_TEMPLATE.replace(
    "{{PAYLOAD}}",
    JSON.stringify(revenuePayloadFor(input))
  )
}
