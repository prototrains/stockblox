export const MISSING_VALUE = "--"

const COMPACT_UNITS = [
  { threshold: 1e18, suffix: "Qi" },
  { threshold: 1e15, suffix: "Qa" },
  { threshold: 1e12, suffix: "T" },
  { threshold: 1e9, suffix: "B" },
  { threshold: 1e6, suffix: "M" },
  { threshold: 1e3, suffix: "K" },
] as const

const groupedNumber = new Intl.NumberFormat("en-US")

const dayInLocalZone = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
})

const dayInUtc = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

function finiteOrNull(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null
  }
  return value
}

export function formatCompact(value: number | null | undefined): string {
  const amount = finiteOrNull(value)
  if (amount === null) return MISSING_VALUE
  const magnitude = Math.abs(amount)
  if (magnitude < 1000) return String(Math.round(amount))
  for (const unit of COMPACT_UNITS) {
    if (magnitude < unit.threshold) continue
    const scaled = amount / unit.threshold
    const text =
      scaled >= 100
        ? String(Math.round(scaled))
        : scaled.toFixed(1).replace(/\.0$/, "")
    return text + unit.suffix
  }
  return String(amount)
}

export function formatFull(value: number | null | undefined): string {
  const amount = finiteOrNull(value)
  if (amount === null) return MISSING_VALUE
  return groupedNumber.format(Math.round(amount))
}

export function formatPercent(
  ratio: number | null | undefined,
  digits = 1
): string {
  const amount = finiteOrNull(ratio)
  if (amount === null) return MISSING_VALUE
  return `${(amount * 100).toFixed(digits)}%`
}

export function formatScore(
  value: number | null | undefined,
  digits = 1
): string {
  const amount = finiteOrNull(value)
  if (amount === null) return MISSING_VALUE
  return amount.toFixed(digits).replace(/\.0+$/, "")
}

export function formatUsd(value: number | null | undefined): string {
  const compact = formatCompact(value)
  return compact === MISSING_VALUE ? MISSING_VALUE : `$${compact}`
}

export function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`
): string {
  return `${formatFull(count)} ${count === 1 ? singular : plural}`
}

export function formatRelativeTime(
  timestamp: number | null | undefined,
  now: number
): string {
  const instant = finiteOrNull(timestamp)
  if (instant === null) return MISSING_VALUE
  const elapsed = now - instant
  if (elapsed < 0) return "just now"
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo ago`
  return `${Math.floor(months / 12)}y ago`
}

export function formatDate(timestamp: number | null | undefined): string {
  const instant = finiteOrNull(timestamp)
  if (instant === null) return MISSING_VALUE
  return dayInLocalZone.format(instant)
}

export function formatDayKey(dayKey: string): string {
  return dayInUtc.format(new Date(`${dayKey}T00:00:00.000Z`))
}
