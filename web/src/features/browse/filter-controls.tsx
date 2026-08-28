import { format, parseISO } from "date-fns"
import { useState } from "react"
import type { DateRange } from "react-day-picker"

import { Button } from "@web/components/ui/button"
import { Calendar } from "@web/components/ui/calendar"
import { DatePickerButton } from "@web/components/ui/date-picker-button"
import { Input } from "@web/components/ui/input"
import { Slider } from "@web/components/ui/slider"
import {
  toDisplayValue,
  toStoredValue,
  type DayRangeFieldSpec,
  type RangeFieldSpec,
} from "@web/features/browse/filter-fields"

const CALENDAR_START_MONTH = new Date(2006, 0)
const DAY_FORMAT = "MMM d, yyyy"

interface RangeDraft {
  low: string
  high: string
}

function rangeDraft(
  low: number | undefined,
  high: number | undefined
): RangeDraft {
  return {
    low: low === undefined ? "" : String(low),
    high: high === undefined ? "" : String(high),
  }
}

function parseDisplayNumber(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (trimmed === "") return undefined
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < 0) return undefined
  return value
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

function thumbValues(
  value: number | readonly number[],
  displayMax: number
): [number, number] {
  if (typeof value === "number") return [value, value]
  return [value[0] ?? 0, value[1] ?? displayMax]
}

function dateRangeLabel(
  from: string | undefined,
  to: string | undefined
): string {
  if (from !== undefined && to !== undefined) {
    return `${format(parseISO(from), DAY_FORMAT)} - ${format(parseISO(to), DAY_FORMAT)}`
  }
  if (from !== undefined) return `From ${format(parseISO(from), DAY_FORMAT)}`
  if (to !== undefined) return `Until ${format(parseISO(to), DAY_FORMAT)}`
  return "Any date"
}

interface RangeBoundInputProps {
  ariaLabel: string
  step: number
  placeholder: string
  value: string
  onValueChange: (value: string) => void
  onCommit: () => void
}

function RangeBoundInput({
  ariaLabel,
  step,
  placeholder,
  value,
  onValueChange,
  onCommit,
}: RangeBoundInputProps) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={0}
      step={step}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      size="xs"
      onChange={(event) => onValueChange(event.target.value)}
      onBlur={onCommit}
      onKeyDown={(event) => {
        if (event.key === "Enter") onCommit()
      }}
      className="tabular w-16 [appearance:textfield] text-center [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
    />
  )
}

interface RangeControlProps {
  spec: RangeFieldSpec
  lowValue: number | undefined
  highValue: number | undefined
  onChange: (low: number | undefined, high: number | undefined) => void
}

export function RangeControl({
  spec,
  lowValue,
  highValue,
  onChange,
}: RangeControlProps) {
  const displayLow = toDisplayValue(spec, lowValue)
  const displayHigh = toDisplayValue(spec, highValue)
  const [synced, setSynced] = useState({ low: displayLow, high: displayHigh })
  const [draft, setDraft] = useState(() => rangeDraft(displayLow, displayHigh))

  if (synced.low !== displayLow || synced.high !== displayHigh) {
    setSynced({ low: displayLow, high: displayHigh })
    setDraft(rangeDraft(displayLow, displayHigh))
  }

  const draftLow = parseDisplayNumber(draft.low) ?? 0
  const draftHigh = parseDisplayNumber(draft.high) ?? spec.displayMax
  const sliderLow = clamp(Math.min(draftLow, draftHigh), 0, spec.displayMax)
  const sliderHigh = clamp(Math.max(draftLow, draftHigh), 0, spec.displayMax)

  function commit(low: number, high: number) {
    onChange(
      low <= 0 ? undefined : toStoredValue(spec, low),
      high >= spec.displayMax ? undefined : toStoredValue(spec, high)
    )
  }

  function commitDraft() {
    if (
      sliderLow === (displayLow ?? 0) &&
      sliderHigh === (displayHigh ?? spec.displayMax)
    ) {
      return
    }
    commit(sliderLow, sliderHigh)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium select-none">{spec.label}</span>
        <div className="flex items-center gap-1">
          <RangeBoundInput
            ariaLabel={`${spec.label} minimum`}
            step={spec.step}
            placeholder="0"
            value={draft.low}
            onValueChange={(low) => setDraft({ ...draft, low })}
            onCommit={commitDraft}
          />
          <span className="text-muted text-xs select-none" aria-hidden>
            to
          </span>
          <RangeBoundInput
            ariaLabel={`${spec.label} maximum`}
            step={spec.step}
            placeholder={String(spec.displayMax)}
            value={draft.high}
            onValueChange={(high) => setDraft({ ...draft, high })}
            onCommit={commitDraft}
          />
        </div>
      </div>
      <Slider
        thumbLabels={[`${spec.label} minimum`, `${spec.label} maximum`]}
        min={0}
        max={spec.displayMax}
        step={spec.step}
        value={[sliderLow, sliderHigh]}
        onValueChange={(value) => {
          const [low, high] = thumbValues(value, spec.displayMax)
          setDraft(rangeDraft(low, high))
        }}
        onValueCommitted={(value) => {
          const [low, high] = thumbValues(value, spec.displayMax)
          commit(low, high)
        }}
      />
    </div>
  )
}

interface DateRangeControlProps {
  spec: DayRangeFieldSpec
  from: string | undefined
  to: string | undefined
  onChange: (from: string | undefined, to: string | undefined) => void
}

export function DateRangeControl({
  spec,
  from,
  to,
  onChange,
}: DateRangeControlProps) {
  // oxlint-disable-next-line react/hook-use-state
  const [today] = useState(() => new Date())
  const RangeIcon = spec.icon
  const hasValue = from !== undefined || to !== undefined
  const selected: DateRange | undefined = hasValue
    ? {
        from: from === undefined ? undefined : parseISO(from),
        to: to === undefined ? undefined : parseISO(to),
      }
    : undefined
  const rangeLabel = dateRangeLabel(from, to)

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-6 items-center justify-between gap-2">
        <span className="text-sm font-medium select-none">{spec.label}</span>
        {hasValue && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => onChange(undefined, undefined)}
          >
            Clear
          </Button>
        )}
      </div>
      <DatePickerButton
        label={rangeLabel}
        ariaLabel={`${spec.label}: ${rangeLabel}`}
        icon={<RangeIcon aria-hidden />}
        size="md"
        muted={!hasValue}
        className="w-full justify-start font-normal"
      >
        {() => (
          <Calendar
            mode="range"
            captionLayout="dropdown"
            startMonth={CALENDAR_START_MONTH}
            endMonth={today}
            defaultMonth={selected?.from ?? today}
            disabled={{ after: today }}
            selected={selected}
            resetOnSelect
            onSelect={(range) => {
              onChange(
                range?.from === undefined
                  ? undefined
                  : format(range.from, "yyyy-MM-dd"),
                range?.to === undefined
                  ? undefined
                  : format(range.to, "yyyy-MM-dd")
              )
            }}
          />
        )}
      </DatePickerButton>
    </div>
  )
}
