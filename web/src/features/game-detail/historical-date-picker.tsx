import { format, parseISO } from "date-fns"

import { dayKeyFromEpochMs } from "@shared/time"
import { Button } from "@web/components/ui/button"
import { Calendar } from "@web/components/ui/calendar"
import { DatePickerButton } from "@web/components/ui/date-picker-button"
import { formatDayKey } from "@web/lib/format"
import { Icons } from "@web/lib/icons"

const DAY_KEY_FORMAT = "yyyy-MM-dd"

interface HistoricalDatePickerProps {
  availableDays: readonly number[]
  value: string | undefined
  onChange: (dayKey: string) => void
}

export function HistoricalDatePicker({
  availableDays,
  value,
  onChange,
}: HistoricalDatePickerProps) {
  const dayKeys = availableDays.map((dayTs) => dayKeyFromEpochMs(dayTs))
  const availableDayKeys = new Set(dayKeys)
  const oldestDayKey = dayKeys[0]
  const newestDayKey = dayKeys.at(-1)
  const olderDayKey =
    value === undefined
      ? newestDayKey
      : dayKeys.findLast((dayKey) => dayKey < value)
  const newerDayKey =
    value === undefined ? undefined : dayKeys.find((dayKey) => dayKey > value)

  const selected = value === undefined ? undefined : parseISO(value)
  const oldestDay =
    oldestDayKey === undefined ? undefined : parseISO(oldestDayKey)
  const newestDay =
    newestDayKey === undefined ? undefined : parseISO(newestDayKey)
  const defaultMonth = selected ?? newestDay

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="sm"
        iconOnly
        aria-label="Older snapshot day"
        disabled={olderDayKey === undefined}
        onClick={() => {
          if (olderDayKey !== undefined) onChange(olderDayKey)
        }}
      >
        <Icons.CaretLeft aria-hidden />
      </Button>
      <DatePickerButton
        label={value === undefined ? "Live" : formatDayKey(value)}
        ariaLabel={
          value === undefined
            ? "Pick a snapshot day"
            : `Snapshot day ${formatDayKey(value)}`
        }
        icon={<Icons.Clock aria-hidden />}
        align="end"
        variant={value === undefined ? "outline" : "default"}
        disabled={availableDayKeys.size === 0}
      >
        {(closePicker) => (
          <Calendar
            mode="single"
            captionLayout="dropdown"
            {...(oldestDay !== undefined && { startMonth: oldestDay })}
            {...(newestDay !== undefined && { endMonth: newestDay })}
            {...(defaultMonth !== undefined && { defaultMonth })}
            selected={selected}
            modifiers={{
              archived: (day) =>
                availableDayKeys.has(format(day, DAY_KEY_FORMAT)),
            }}
            modifiersClassNames={{ archived: "text-primary" }}
            disabled={(day) =>
              !availableDayKeys.has(format(day, DAY_KEY_FORMAT))
            }
            onSelect={(next) => {
              if (next === undefined) return
              onChange(format(next, DAY_KEY_FORMAT))
              closePicker()
            }}
          />
        )}
      </DatePickerButton>
      <Button
        variant="outline"
        size="sm"
        iconOnly
        aria-label="Newer snapshot day"
        disabled={newerDayKey === undefined}
        onClick={() => {
          if (newerDayKey !== undefined) onChange(newerDayKey)
        }}
      >
        <Icons.CaretRight aria-hidden />
      </Button>
    </div>
  )
}
