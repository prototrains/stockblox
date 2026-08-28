import { type StaticDecode, type TSchema, Type } from "@sinclair/typebox"

import { lazyChecker } from "@server/core/typebox"
import type { InsightKind } from "@shared/insights"

const MAX_LIST_ITEMS = 6
const MAX_MONETIZATION_FEATURES = 8
const MAX_POST_ACQUISITION_STEPS = 10
const DEFAULT_CONFIDENCE = "Medium"

function trimToNull(value: string | null): string | null {
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

const nullableProse = Type.Transform(Type.Union([Type.String(), Type.Null()]))
  .Decode(trimToNull)
  .Encode((value) => value)

const requiredProse = Type.String({ minLength: 1 })

function proseList(maxItems: number) {
  return Type.Transform(Type.Array(Type.String()))
    .Decode((items) => {
      const collected: string[] = []
      for (const item of items) {
        const text = item.trim()
        if (text.length === 0) continue
        collected.push(text)
        if (collected.length >= maxItems) break
      }
      return collected
    })
    .Encode((items) => items)
}

const analysisContentSchema = Type.Object({
  investmentRating: requiredProse,
  acquisitionAttractivenessScore: Type.Number(),
  executiveSummary: requiredProse,
  strengths: proseList(MAX_LIST_ITEMS),
  weaknesses: proseList(MAX_LIST_ITEMS),
  risks: proseList(MAX_LIST_ITEMS),
  audienceAndCommunity: nullableProse,
  keyQuestionsForSeller: proseList(MAX_LIST_ITEMS),
  webInsights: Type.Object({
    gameConcept: nullableProse,
    socialBuzz: nullableProse,
    longevitySignal: nullableProse,
    statsVsNarrative: nullableProse,
  }),
  platformContext: Type.Object({
    discoveryAndPolicy: nullableProse,
    genreOutlook: nullableProse,
    acquisitionImplication: nullableProse,
  }),
  monetizationAnalysis: Type.Object({
    currentEstimateUsdMonthly: Type.Number(),
    optimizationPotential: requiredProse,
    keyStrategies: proseList(MAX_LIST_ITEMS),
  }),
  growthAnalysis: Type.Object({
    trajectory: requiredProse,
    saturationRisk: requiredProse,
    viralityPotential: requiredProse,
    competitivePosition: requiredProse,
  }),
  acquisitionValuation: Type.Object({
    priceRangeLowUsd: Type.Number(),
    priceRangeHighUsd: Type.Number(),
    valuationBasis: requiredProse,
    postAcquisitionSteps: Type.Array(
      Type.Object({
        phase: requiredProse,
        timeframe: requiredProse,
        action: requiredProse,
        rationale: nullableProse,
      }),
      { minItems: 1, maxItems: MAX_POST_ACQUISITION_STEPS }
    ),
  }),
  verdict: nullableProse,
})

const revenueContentSchema = Type.Transform(
  Type.Object({
    estimatedMonthlyUsd: Type.Number(),
    estimateLowUsd: Type.Number(),
    estimateHighUsd: Type.Number(),
    confidence: nullableProse,
    confidenceReason: nullableProse,
    monetizationSummary: nullableProse,
    gamepassSummary: nullableProse,
    monetizationFeatures: proseList(MAX_MONETIZATION_FEATURES),
    keyRevenueDrivers: proseList(MAX_LIST_ITEMS),
    strategies: proseList(MAX_LIST_ITEMS),
    assumptions: proseList(MAX_LIST_ITEMS),
  })
)
  .Decode((shape) => {
    const estimatedMonthlyUsd = Math.round(shape.estimatedMonthlyUsd)
    return {
      ...shape,
      estimatedMonthlyUsd,
      estimateLowUsd: Math.round(
        Math.min(shape.estimateLowUsd, estimatedMonthlyUsd)
      ),
      estimateHighUsd: Math.round(
        Math.max(shape.estimateHighUsd, estimatedMonthlyUsd)
      ),
      confidence: shape.confidence ?? DEFAULT_CONFIDENCE,
    }
  })
  .Encode((content) => content)

function contentDecoder<Schema extends TSchema>(schema: Schema) {
  const checker = lazyChecker(schema)
  return function decodeContent(value: unknown): StaticDecode<Schema> | null {
    try {
      return checker().Decode(value)
    } catch {
      return null
    }
  }
}

export const decodeAnalysisContent = contentDecoder(analysisContentSchema)
export const decodeRevenueContent = contentDecoder(revenueContentSchema)

type AnalysisContent = StaticDecode<typeof analysisContentSchema>
export type RevenueContent = StaticDecode<typeof revenueContentSchema>

export interface InsightContentByKind {
  analysis: AnalysisContent
  revenue: RevenueContent
}

export type InsightContent = InsightContentByKind[InsightKind]
