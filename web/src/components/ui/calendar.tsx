import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react"
import { useEffect, useRef, type ComponentProps } from "react"
import {
  DayPicker,
  getDefaultClassNames,
  useDayPicker,
  type ChevronProps,
  type DayButton,
  type DropdownProps,
  type RootProps,
} from "react-day-picker"

import { Button, buttonVariants } from "@web/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@web/components/ui/select"
import { cn } from "@web/lib/utils"

function CalendarRoot({ className, rootRef, ...props }: RootProps) {
  return (
    <div data-slot="calendar" ref={rootRef} className={className} {...props} />
  )
}

function CalendarChevron({ className, orientation }: ChevronProps) {
  if (orientation === "left") {
    return (
      <IconChevronLeft className={cn("size-4", className)} aria-hidden="true" />
    )
  }
  if (orientation === "right") {
    return (
      <IconChevronRight
        className={cn("size-4", className)}
        aria-hidden="true"
      />
    )
  }
  return (
    <IconChevronDown className={cn("size-4", className)} aria-hidden="true" />
  )
}

function CalendarDayButton({
  className,
  modifiers,
  day: _day,
  ...props
}: ComponentProps<typeof DayButton>) {
  const defaultClassNames = getDefaultClassNames()
  const buttonRef = useRef<HTMLButtonElement>(null)

  const isFocusedDay = modifiers["focused"]

  useEffect(() => {
    if (isFocusedDay && document.activeElement !== buttonRef.current) {
      buttonRef.current?.focus()
    }
  }, [isFocusedDay])

  return (
    <Button
      ref={buttonRef}
      variant="ghost"
      size="md"
      iconOnly
      data-selected-single={
        (modifiers["selected"] &&
          !modifiers["range_start"] &&
          !modifiers["range_end"] &&
          !modifiers["range_middle"]) ||
        undefined
      }
      data-range-start={modifiers["range_start"] || undefined}
      data-range-end={modifiers["range_end"] || undefined}
      data-range-middle={modifiers["range_middle"] || undefined}
      className={cn(
        "group-data-[focused=true]/day:border-ring group-data-[focused=true]/day:ring-ring/50 data-range-end:before:bg-primary data-range-end:text-primary-foreground data-range-middle:text-foreground data-range-start:before:bg-primary data-range-start:text-primary-foreground data-selected-single:before:bg-primary data-selected-single:text-primary-foreground hover:text-foreground relative isolate z-10 flex h-full w-full flex-col gap-1 border-0 px-0 leading-none font-normal group-data-[focused=true]/day:relative group-data-[focused=true]/day:z-10 group-data-[focused=true]/day:ring-3 before:inset-0 data-range-end:rounded-md data-range-end:rounded-r-md data-range-middle:rounded-none data-range-middle:before:bg-white/8 data-range-start:rounded-md data-range-start:rounded-l-md [&>span]:text-xs [&>span]:opacity-70",
        defaultClassNames.day,
        className
      )}
      {...props}
    />
  )
}

type CalendarNavigationDropdownProps = DropdownProps & {
  unit: "month" | "year"
}

function CalendarNavigationDropdown({
  unit,
  options,
  value,
  disabled,
  "aria-label": ariaLabel,
}: CalendarNavigationDropdownProps) {
  const { goToMonth, months } = useDayPicker()
  const dropdownOptions = options ?? []
  const items: Record<string, string> = {}
  for (const option of dropdownOptions) {
    items[String(option.value)] = option.label
  }

  return (
    <Select
      items={items}
      value={value === undefined ? undefined : String(value)}
      onValueChange={(nextValue) => {
        const shownMonth = months[0]?.date
        if (nextValue === null || shownMonth === undefined) return
        const target = new Date(shownMonth)
        if (unit === "month") target.setMonth(Number(nextValue))
        else target.setFullYear(Number(nextValue))
        goToMonth(target)
      }}
    >
      <SelectTrigger
        className="w-full"
        aria-label={ariaLabel}
        disabled={disabled}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {dropdownOptions.map((option) => (
          <SelectItem
            key={option.value}
            value={String(option.value)}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function CalendarMonthsDropdown(props: DropdownProps) {
  return <CalendarNavigationDropdown unit="month" {...props} />
}

function CalendarYearsDropdown(props: DropdownProps) {
  return <CalendarNavigationDropdown unit="year" {...props} />
}

const CALENDAR_COMPONENTS = {
  MonthsDropdown: CalendarMonthsDropdown,
  YearsDropdown: CalendarYearsDropdown,
  Root: CalendarRoot,
  Chevron: CalendarChevron,
  DayButton: CalendarDayButton,
} satisfies ComponentProps<typeof DayPicker>["components"]

function Calendar({
  className,
  showOutsideDays = true,
  fixedWeeks = true,
  captionLayout = "label",
  ...props
}: ComponentProps<typeof DayPicker>) {
  const defaultClassNames = getDefaultClassNames()

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      fixedWeeks={fixedWeeks}
      className={cn(
        "bg-background p-2 [--cell-size:--spacing(8)] in-data-[slot=popover-content]:bg-transparent",
        String.raw`rtl:**:[.rdp-button\_next>svg]:rotate-180`,
        String.raw`rtl:**:[.rdp-button\_previous>svg]:rotate-180`,
        className
      )}
      captionLayout={captionLayout}
      formatters={{
        formatMonthDropdown: (date) =>
          date.toLocaleString(undefined, { month: "short" }),
      }}
      classNames={{
        root: cn("w-60", defaultClassNames.root),
        months: cn(
          "relative flex flex-col gap-3 md:flex-row",
          defaultClassNames.months
        ),
        month: cn("flex w-full flex-col gap-3", defaultClassNames.month),
        nav: cn(
          "pointer-events-none absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1",
          defaultClassNames.nav
        ),
        button_previous: cn(
          buttonVariants({ variant: "ghost" }),
          "pointer-events-auto size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
          defaultClassNames.button_previous
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost" }),
          "pointer-events-auto size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
          defaultClassNames.button_next
        ),
        month_caption: cn(
          "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
          defaultClassNames.month_caption
        ),
        dropdowns: cn(
          "text-2sm flex h-(--cell-size) w-full items-center justify-center gap-1 font-medium",
          defaultClassNames.dropdowns
        ),
        dropdown_root: cn(
          "relative min-w-0 flex-1 rounded-md",
          defaultClassNames.dropdown_root
        ),
        caption_label: cn(
          "font-medium select-none",
          captionLayout === "label"
            ? "text-sm"
            : "[&>svg]:text-muted flex items-center gap-1 rounded-md text-sm [&>svg]:size-3.5",
          defaultClassNames.caption_label
        ),
        month_grid: cn("w-full border-collapse", defaultClassNames.month_grid),
        weekdays: cn("flex", defaultClassNames.weekdays),
        weekday: cn(
          "text-muted text-2sm flex-1 rounded-md font-normal select-none",
          defaultClassNames.weekday
        ),
        week: cn("mt-1 flex w-full", defaultClassNames.week),
        day: cn(
          "group/day relative h-(--cell-size) w-full rounded-md p-0 text-center select-none [&:first-child[data-selected=true]_button]:rounded-l-md [&:last-child[data-selected=true]_button]:rounded-r-md",
          defaultClassNames.day
        ),
        range_start: cn(
          "relative isolate z-0 rounded-l-md bg-white/8 after:absolute after:inset-y-0 after:right-0 after:w-4 after:bg-white/8",
          defaultClassNames.range_start
        ),
        range_middle: cn("rounded-none", defaultClassNames.range_middle),
        range_end: cn(
          "relative isolate z-0 rounded-r-md bg-white/8 after:absolute after:inset-y-0 after:left-0 after:w-4 after:bg-white/8",
          defaultClassNames.range_end
        ),
        today: cn(
          "text-foreground rounded-md bg-white/8 data-[selected=true]:rounded-none",
          defaultClassNames.today
        ),
        outside: cn(
          "text-muted aria-selected:text-muted",
          defaultClassNames.outside
        ),
        disabled: cn("text-muted opacity-50", defaultClassNames.disabled),
        hidden: cn("invisible", defaultClassNames.hidden),
      }}
      components={CALENDAR_COMPONENTS}
      {...props}
    />
  )
}

export { Calendar }
