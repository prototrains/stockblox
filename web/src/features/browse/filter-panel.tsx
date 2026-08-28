import { useId, type ReactNode } from "react"

import type { FilterSnapshot } from "@shared/filters"
import { Badge } from "@web/components/ui/badge"
import { Button } from "@web/components/ui/button"
import { Card } from "@web/components/ui/card"
import { Label } from "@web/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@web/components/ui/select"
import { Separator } from "@web/components/ui/separator"
import { Switch } from "@web/components/ui/switch"
import { ColumnPickerSection } from "@web/features/browse/column-picker"
import {
  DateRangeControl,
  RangeControl,
} from "@web/features/browse/filter-controls"
import {
  CREATOR_TYPE_LABELS,
  DAY_RANGES,
  METRIC_RANGES,
  SCORE_RANGES,
  SORT_DIRECTION_ICONS,
  SORT_LABELS,
  isCreatorType,
  isSortOption,
} from "@web/features/browse/filter-fields"
import {
  activeFilterCount,
  gamesFilterSnapshot,
  rangePatch,
  type GamesSearch,
  type GamesSearchInput,
} from "@web/features/browse/filter-url"
import { FilterPresetsSection } from "@web/features/browse/presets"
import type { TableColumnId } from "@web/features/browse/table-columns"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

const ALL_GENRES = "__all__"
const ANY_CREATOR = "__any__"

interface GamesFilterPanelProps {
  search: GamesSearch
  searchDraft: string
  onPatch: (patch: GamesSearchInput) => void
  onReset: () => void
  onApplyPreset: (filters: FilterSnapshot) => void
  genres: readonly string[]
  columns: readonly TableColumnId[]
  onColumnsChange: (columns: readonly TableColumnId[]) => void
  className?: string
  headerAction?: ReactNode
}

export function GamesFilterPanel({
  search,
  searchDraft,
  onPatch,
  onReset,
  onApplyPreset,
  genres,
  columns,
  onColumnsChange,
  className,
  headerAction,
}: GamesFilterPanelProps) {
  const fieldIdPrefix = useId()
  const genreItems: Record<string, string> = { [ALL_GENRES]: "All genres" }
  for (const genre of genres) genreItems[genre] = genre
  const creatorItems = { [ANY_CREATOR]: "Any creator", ...CREATOR_TYPE_LABELS }
  const SortDirectionIcon = SORT_DIRECTION_ICONS[search.sortDirection]

  const activeCount = activeFilterCount(search)
  const canReset = activeCount > 0 || searchDraft.trim().length > 0

  return (
    <Card className={cn("h-full min-h-0 gap-0 py-0", className)}>
      <div className="flex shrink-0 items-center justify-between gap-2 px-5 pt-4 pb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold select-none">Filters</h2>
          {activeCount > 0 && (
            <Badge
              className="size-4 justify-center p-0"
              aria-label={`${activeCount} active filters`}
            >
              {activeCount}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            disabled={!canReset}
            onClick={onReset}
          >
            Reset all
          </Button>
          {headerAction}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 scrollbar-gutter-stable flex-col gap-5 overflow-y-auto px-5 pt-1 pb-5">
        {search.mode === "advanced" && (
          <>
            <ColumnPickerSection
              columns={columns}
              onColumnsChange={onColumnsChange}
            />
            <Separator />
          </>
        )}

        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3 px-0.5">
            <Label
              htmlFor={`${fieldIdPrefix}-search-creator`}
              className="text-muted text-xs font-normal"
            >
              Match creator name
            </Label>
            <Switch
              id={`${fieldIdPrefix}-search-creator`}
              size="sm"
              checked={search.searchCreator ?? false}
              onCheckedChange={(checked) =>
                onPatch({ searchCreator: checked ? true : undefined })
              }
            />
          </div>
          <div className="flex items-center justify-between gap-3 px-0.5">
            <Label
              htmlFor={`${fieldIdPrefix}-search-description`}
              className="text-muted text-xs font-normal"
            >
              Match description
            </Label>
            <Switch
              id={`${fieldIdPrefix}-search-description`}
              size="sm"
              checked={search.searchDescription ?? false}
              onCheckedChange={(checked) =>
                onPatch({ searchDescription: checked ? true : undefined })
              }
            />
          </div>
        </div>

        {search.mode === "simple" && (
          <Select
            items={SORT_LABELS}
            value={search.sort}
            onValueChange={(value) =>
              onPatch({ sort: isSortOption(value) ? value : search.sort })
            }
          >
            <div className="flex flex-col gap-1.5">
              <SelectLabel>Sort by</SelectLabel>
              <div className="flex items-center gap-2">
                <SelectTrigger size="md" className="min-w-0 flex-1">
                  <SelectValue />
                </SelectTrigger>
                <Button
                  variant="outline"
                  size="md"
                  iconOnly
                  aria-label={
                    search.sortDirection === "asc"
                      ? "Sorted ascending"
                      : "Sorted descending"
                  }
                  onClick={() =>
                    onPatch({
                      sortDirection:
                        search.sortDirection === "asc" ? "desc" : "asc",
                    })
                  }
                >
                  <SortDirectionIcon aria-hidden />
                </Button>
              </div>
              <SelectContent>
                {Object.entries(SORT_LABELS).map(([option, label]) => (
                  <SelectItem key={option} value={option}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </div>
          </Select>
        )}

        <Select
          items={genreItems}
          value={search.genre ?? ALL_GENRES}
          onValueChange={(value) =>
            onPatch({
              genre:
                typeof value === "string" && value !== ALL_GENRES
                  ? value
                  : undefined,
            })
          }
        >
          <div className="flex flex-col gap-1.5">
            <SelectLabel>Genre</SelectLabel>
            <SelectTrigger size="md" className="w-full">
              <Icons.Genre aria-hidden />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_GENRES}>All genres</SelectItem>
              {genres.map((genre) => (
                <SelectItem key={genre} value={genre}>
                  {genre}
                </SelectItem>
              ))}
            </SelectContent>
          </div>
        </Select>

        <Select
          items={creatorItems}
          value={search.creatorType ?? ANY_CREATOR}
          onValueChange={(value) =>
            onPatch({
              creatorType: isCreatorType(value) ? value : undefined,
            })
          }
        >
          <div className="flex flex-col gap-1.5">
            <SelectLabel>Creator type</SelectLabel>
            <SelectTrigger size="md" className="w-full">
              <Icons.User aria-hidden />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY_CREATOR}>Any creator</SelectItem>
              {Object.entries(CREATOR_TYPE_LABELS).map(
                ([creatorType, label]) => (
                  <SelectItem key={creatorType} value={creatorType}>
                    {label}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </div>
        </Select>

        <div className="flex items-center justify-between gap-3 px-0.5">
          <Label
            htmlFor={`${fieldIdPrefix}-verified-only`}
            className="text-muted text-xs font-normal"
          >
            Verified creators only
          </Label>
          <Switch
            id={`${fieldIdPrefix}-verified-only`}
            size="sm"
            checked={search.verifiedOnly ?? false}
            onCheckedChange={(checked) =>
              onPatch({ verifiedOnly: checked ? true : undefined })
            }
          />
        </div>

        <Separator />

        {DAY_RANGES.map((spec) => (
          <DateRangeControl
            key={spec.fromKey}
            spec={spec}
            from={search[spec.fromKey]}
            to={search[spec.toKey]}
            onChange={(from, to) =>
              onPatch(rangePatch(spec.fromKey, spec.toKey, from, to))
            }
          />
        ))}

        <Separator />

        {METRIC_RANGES.map((spec) => (
          <RangeControl
            key={spec.minKey}
            spec={spec}
            lowValue={search[spec.minKey]}
            highValue={search[spec.maxKey]}
            onChange={(low, high) =>
              onPatch(rangePatch(spec.minKey, spec.maxKey, low, high))
            }
          />
        ))}

        <Separator />

        {SCORE_RANGES.map((spec) => (
          <RangeControl
            key={spec.minKey}
            spec={spec}
            lowValue={search[spec.minKey]}
            highValue={search[spec.maxKey]}
            onChange={(low, high) =>
              onPatch(rangePatch(spec.minKey, spec.maxKey, low, high))
            }
          />
        ))}

        <Separator />

        <FilterPresetsSection
          filters={gamesFilterSnapshot(search)}
          onApply={onApplyPreset}
        />
      </div>
    </Card>
  )
}
