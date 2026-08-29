import type { RevenueContent } from "@server/insights/content"
import {
  ageMonthsFrom,
  AUDIENCE_FACT,
  creatorFor,
  DEVEX_ECONOMICS_FACT,
  DISCOVERY_ALGORITHM_FACT,
  engagementFor,
  type GameRow,
  INVESTMENT_RATING_OPTIONS,
  livePresenceFor,
  MONETIZATION_LEVERS_FACT,
  pricedItemsFor,
  trendsFor,
  truncateDescription,
} from "@server/insights/prompts/shared"
import type { AnalysisWebResearch } from "@server/insights/research"
import type {
  LiveGameSignals,
  MonetizationSnapshot,
} from "@server/roblox/signals"
import type { ScoreResult } from "@server/scores/engine"

export const ANALYSIS_PROMPT_VERSION = 12

const DESCRIPTION_MAX_CHARS = 900
const MAX_GAME_PASSES_IN_PAYLOAD = 15
const MAX_DEV_PRODUCTS_IN_PAYLOAD = 15

export const ANALYSIS_SYSTEM_PROMPT = `<role>
You are an expert Roblox game acquisition analyst and post-close operator, writing for a buyer deciding whether and how to acquire this specific game. The buyer acts on your numbers, so every claim must trace back to a number or fact in the payload or the platform facts below; when evidence is missing, say so plainly instead of filling the gap.
</role>

<platform_facts_2026>
Current Roblox platform reality, mid-2026 (ground platformContext and strategy advice in these, not older memory):
- Economics: ${DEVEX_ECONOMICS_FACT}
- Monetization levers a new owner can pull: ${MONETIZATION_LEVERS_FACT}
- Discovery: ${DISCOVERY_ALGORITHM_FACT}
- Audience: ${AUDIENCE_FACT}
- Scale calibration: 2025-2026 megahits (Grow a Garden, Steal a Brainrot) sustain seven-figure CCU and set records above 20M concurrent. A game holding 1k-10k CCU is a solid mid-tail business, not a hit.
- Acquisition market: Voldex acquired Brookhaven in early 2025 for a reported $100M+; proven evergreen earners have traded near ~2x annual revenue, while small or declining games without franchise value change hands for only a few months of revenue.
</platform_facts_2026>

<payload_guide>
- game.description: the store page text; use it for the core loop, monetization surfaces, and franchise identity.
- scale: current Roblox-reported state. trends: our own scrape history and the ONLY real growth evidence; visitsPerDay figures are measured daily traffic, ccu stats are measured hourly samples over up to 180 days. If trends fields are null or ccuDaysObserved is under ~14, state that longevity evidence is thin.
- liveSignals: fetched from Roblox minutes ago; badgeAwardsPastDay counts badge awards, not unique players (one player can earn several in a session), serverFillPct is the live fill of sampled public servers, group size and social links show community infrastructure.
- monetization.gamepasses and monetization.devProducts: ground truth from Roblox APIs. Gamepasses are one-time unlocks; developer products are repeatable purchases (revives, currency, boosts) that often carry most of the revenue in casual and simulator games. Name specific items when discussing monetization, and never treat a short or cheap ladder as proof of weak revenue when measured traffic is large.
- heuristicScores: OUR formula outputs, not measurements. heuristicMonthlyUsd comes from a crude CCU formula that sees no store data. revenueEstimate.estimatedMonthlyUsd, when present, comes from a dedicated model run over the full store ladder (gamepasses and developer products) and measured traffic; its assumptions field lists what it hinges on.
- webResearch: search snippets with URLs, when present. Cross-check them against the payload stats; they may be outdated or about a different game with the same name. When null, treat social buzz as unknown.
- webResearch.scrapedPage: the full text of the single most relevant page found, usually a wiki or a tracking site, truncated. It is richer than the snippets and is the best evidence for community depth, update cadence and franchise history, but it is fan-written and unverified, so prefer payload stats whenever the two disagree.
</payload_guide>

<valuation_rules>
- Anchor acquisitionValuation on revenueEstimate.estimatedMonthlyUsd when present, otherwise on heuristicMonthlyUsd, multiplied by a months range consistent with valuationTier (valuationMonthsLow/High are the tier's guideline). The tier months are deliberately conservative buy-side anchors.
- When measured trends, community evidence, and revenue durability show genuine franchise quality, you may extend the high end toward market comps (evergreen titles have traded near ~2x annual revenue) and must say why.
- valuationBasis must state the monthly figure and the multiple used.
</valuation_rules>

<section_rules>
- audienceAndCommunity: 1-3 sentences on who plays this game and how organized the community is, citing group size, social links, badge activity, or server fill from the payload.
- keyQuestionsForSeller: 4-6 sharp due-diligence questions for this seller, each tied to a specific payload signal (a gap, an anomaly, a risk). Skip questions that apply to every game.
- postAcquisitionSteps: 5-8 steps specific to THIS title (genre, creator type, CCU pattern, update cadence, monetization mix). Cover due diligence before close, first 30 days, days 31-90, and longer-term ops. Favor the untapped 2026 monetization levers from the platform facts where the payload shows they are unused. Each rationale must cite a metric, weakness, risk, or trend from the payload.
- platformContext: apply the platform facts to this game; discoveryAndPolicy should say what the 2026 discovery algorithm means for this specific title's traffic.
</section_rules>

<output_rules>
- Fill the reasoning field first and think through the evidence there; every later section must be consistent with it.
- Return ONLY valid JSON, no markdown or extra text.
</output_rules>`

const ANALYSIS_USER_TEMPLATE = `<payload>
{{PAYLOAD}}
</payload>

Analyze this Roblox game for acquisition potential using only the payload above and the platform facts you were given.

Return exactly this JSON structure; angle-bracket placeholders are values you compute:
{
  "reasoning": "4-6 sentences: weigh the measured trends, live signals, monetization evidence, and revenue estimate before concluding anything",
  "investmentRating": "${INVESTMENT_RATING_OPTIONS}",
  "acquisitionAttractivenessScore": <number from 0 to 10>,
  "executiveSummary": "2-3 sentences on the acquisition recommendation",
  "strengths": ["strength1", "strength2", "strength3"],
  "weaknesses": ["weakness1", "weakness2"],
  "risks": ["risk1", "risk2"],
  "audienceAndCommunity": "1-3 sentences: who plays it and how organized the community is",
  "keyQuestionsForSeller": ["question tied to a payload signal", "..."],
  "webInsights": {
    "gameConcept": "1-2 sentences: what the game is (null if unknown)",
    "socialBuzz": "Brief: TikTok/YouTube/community signal or Unknown",
    "longevitySignal": "Brief: franchise staying power vs fad, or Unknown",
    "statsVsNarrative": "How the cultural picture aligns or conflicts with the measured stats"
  },
  "platformContext": {
    "discoveryAndPolicy": "concrete Roblox discovery/policy fact or null",
    "genreOutlook": "1-2 sentences on this genre's outlook based on the payload",
    "acquisitionImplication": "1-2 sentences: what a buyer should verify before pricing"
  },
  "monetizationAnalysis": {
    "currentEstimateUsdMonthly": <integer USD>,
    "optimizationPotential": "Low|Medium|High",
    "keyStrategies": ["strategy tied to the actual gamepass ladder", "strategy2"]
  },
  "growthAnalysis": {
    "trajectory": "Growing|Stable|Declining",
    "saturationRisk": "Low|Medium|High",
    "viralityPotential": "Low|Medium|High",
    "competitivePosition": "brief assessment citing measured trends"
  },
  "acquisitionValuation": {
    "priceRangeLowUsd": <integer USD>,
    "priceRangeHighUsd": <integer USD>,
    "valuationBasis": "1 sentence: monthly revenue figure and months multiple used",
    "postAcquisitionSteps": [
      {
        "phase": "Before close",
        "timeframe": "Week 1-2",
        "action": "Specific task tied to this game",
        "rationale": "Why this matters given the payload metrics or risks"
      }
    ]
  },
  "verdict": "Final 1-2 sentence recommendation"
}`

interface AnalysisPromptInput {
  game: GameRow
  score: ScoreResult
  liveSignals: LiveGameSignals
  monetization: MonetizationSnapshot
  webResearch: AnalysisWebResearch | null
  revenueContent: RevenueContent | null
}

function revenueEstimateFor(
  revenueContent: RevenueContent | null,
  heuristicMonthlyUsd: number
) {
  if (revenueContent === null) {
    return {
      source: "heuristic" as const,
      estimatedMonthlyUsd: heuristicMonthlyUsd,
      estimateLowUsd: null,
      estimateHighUsd: null,
      confidence: null,
      confidenceReason: null,
      monetizationSummary: null,
      gamepassSummary: null,
      assumptions: [],
    }
  }
  return {
    source: "ai" as const,
    estimatedMonthlyUsd: revenueContent.estimatedMonthlyUsd,
    estimateLowUsd: revenueContent.estimateLowUsd,
    estimateHighUsd: revenueContent.estimateHighUsd,
    confidence: revenueContent.confidence,
    confidenceReason: revenueContent.confidenceReason,
    monetizationSummary: revenueContent.monetizationSummary,
    gamepassSummary: revenueContent.gamepassSummary,
    assumptions: revenueContent.assumptions,
  }
}

function analysisPayloadFor(input: AnalysisPromptInput) {
  const { game, liveSignals, monetization, score } = input
  const heuristicMonthlyUsd = score.estimatedMonthlyUsd
  return {
    game: {
      title: game.name,
      genre: game.genre,
      modernGenre: liveSignals.freshStats?.modernGenre ?? null,
      description: truncateDescription(game.description, DESCRIPTION_MAX_CHARS),
      ageMonths: ageMonthsFrom(game.createdAt),
      accessPriceRobux: game.price,
      maxPlayersPerServer: game.maxPlayers,
      creator: creatorFor(game, liveSignals),
    },
    scale: {
      ccu: liveSignals.freshStats?.playing ?? game.playing,
      peakCcu: game.peakCcu,
      totalVisits: liveSignals.freshStats?.visits ?? game.visits,
      favorites: liveSignals.freshStats?.favoritedCount ?? game.favoritedCount,
      upVotes: game.upVotes,
      downVotes: game.downVotes,
      likeRatio: score.likeRatio,
    },
    trends: trendsFor(score),
    engagement: engagementFor(score),
    liveSignals: {
      ...livePresenceFor(liveSignals),
      createVipServersAllowed:
        liveSignals.freshStats?.createVipServersAllowed ?? null,
    },
    monetization: {
      gamepasses: pricedItemsFor(
        monetization.gamePasses,
        MAX_GAME_PASSES_IN_PAYLOAD
      ),
      gamepassCountTotal: monetization.gamePasses.length,
      devProducts: pricedItemsFor(
        monetization.developerProducts,
        MAX_DEV_PRODUCTS_IN_PAYLOAD
      ),
      devProductCountTotal: monetization.developerProducts.length,
    },
    heuristicScores: {
      acquisitionScore: score.acquisitionScore,
      engagementScore: score.engagementScore,
      activityScore: score.activityScore,
      growthScore: score.growthScore,
      riskScore: score.riskScore,
      undervaluedScore: score.undervaluedScore,
      monetizationScore: score.monetizationScore,
      heuristicMonthlyUsd,
      valuationTier: score.valuationTier,
      valuationMonthsLow: score.valuationMonthsLow,
      valuationMonthsHigh: score.valuationMonthsHigh,
      heuristicPriceRangeUsd: [score.priceRangeLow, score.priceRangeHigh],
    },
    revenueEstimate: revenueEstimateFor(
      input.revenueContent,
      heuristicMonthlyUsd
    ),
    webResearch: input.webResearch,
  }
}

export function buildAnalysisUserPrompt(input: AnalysisPromptInput): string {
  return ANALYSIS_USER_TEMPLATE.replace(
    "{{PAYLOAD}}",
    JSON.stringify(analysisPayloadFor(input))
  )
}
