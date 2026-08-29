import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query"
import { useEffect, useState } from "react"

import type { FilterSnapshot, SortOption } from "@shared/filters"
import {
  GameCardGridSkeleton,
  InfiniteGameCardGrid,
} from "@web/components/shared/game-grid"
import { QueryView } from "@web/components/shared/query-view"
import { StateView } from "@web/components/shared/state-view"
import { Button } from "@web/components/ui/button"
import { DialogCloseButton } from "@web/components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@web/components/ui/input-group"
import { SegmentedControl } from "@web/components/ui/segmented-control"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@web/components/ui/sheet"
import { Skeleton } from "@web/components/ui/skeleton"
import type { BrowseMode } from "@web/features/browse/filter-fields"
import { GamesFilterPanel } from "@web/features/browse/filter-panel"
import {
  clearedGamesSearch,
  gamesFilterSnapshot,
  gamesSearchFromSnapshot,
  patchGamesSearch,
  rememberGamesSearch,
  type GamesSearch,
  type GamesSearchInput,
} from "@web/features/browse/filter-url"
import {
  GamesTable,
  GamesTableSkeleton,
} from "@web/features/browse/games-table"
import {
  loadTableColumns,
  rememberTableColumns,
  type TableColumnId,
} from "@web/features/browse/table-columns"
import { gamesListQuery, genresQuery } from "@web/features/games/queries"
import { useDebouncedValue } from "@web/lib/hooks/use-debounced-value"
import { Icons, type IconComponent } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

const SEARCH_DEBOUNCE_MS = 300
const GAMES_SCROLL_RESTORATION_ID = "games-grid"
const GAMES_TABLE_SCROLL_RESTORATION_ID = "games-table"

const MODE_OPTIONS = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
] as const satisfies readonly { value: BrowseMode; label: string }[]

const QUICK_SORTS = [
  { sort: "playing", label: "Most played", icon: Icons.Users },
  { sort: "acquisitionScore", label: "Top targets", icon: Icons.Target },
  { sort: "growthScore", label: "Growing fast", icon: Icons.TrendingUp },
  { sort: "undervaluedScore", label: "Undervalued", icon: Icons.Sparkles },
  { sort: "newest", label: "Freshly indexed", icon: Icons.CalendarPlus },
] as const satisfies readonly {
  sort: SortOption
  label: string
  icon: IconComponent
}[]

interface GamesBrowseProps {
  search: GamesSearch
  onSearchChange: (next: GamesSearch) => void
}

export function GamesBrowse({ search, onSearchChange }: GamesBrowseProps) {
  const committedSearch = search.search ?? ""
  const [searchDraft, setSearchDraft] = useState(committedSearch)
  const [syncedSearch, setSyncedSearch] = useState(committedSearch)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [columns, setColumns] = useState(loadTableColumns)
  const debouncedDraft = useDebouncedValue(searchDraft, SEARCH_DEBOUNCE_MS)
  const advanced = search.mode === "advanced"

  if (syncedSearch !== committedSearch) {
    setSyncedSearch(committedSearch)
    if (debouncedDraft.trim() !== committedSearch) {
      setSearchDraft(committedSearch)
    }
  }

  const list = useInfiniteQuery({
    ...gamesListQuery(gamesFilterSnapshot(search)),
    placeholderData: keepPreviousData,
  })
  const genres = useQuery(genresQuery())

  useEffect(() => {
    rememberGamesSearch(search)
  }, [search])

  useEffect(() => {
    if (debouncedDraft !== searchDraft) return
    const nextSearchText = searchDraft.trim()
    if (nextSearchText === committedSearch) return
    onSearchChange(
      patchGamesSearch(search, {
        search: nextSearchText.length > 0 ? nextSearchText : undefined,
      })
    )
  }, [committedSearch, debouncedDraft, onSearchChange, search, searchDraft])

  function changeColumns(nextColumns: readonly TableColumnId[]) {
    setColumns(nextColumns)
    rememberTableColumns(nextColumns)
  }

  function changeSort(nextSort: SortOption) {
    onSearchChange(
      patchGamesSearch(search, {
        sort: nextSort,
        sortDirection:
          search.sort === nextSort && search.sortDirection === "desc"
            ? "asc"
            : "desc",
      })
    )
  }

  const panelProps = {
    search,
    searchDraft,
    onPatch: (patch: GamesSearchInput) => {
      onSearchChange(patchGamesSearch(search, patch))
    },
    onReset: () => {
      setSearchDraft("")
      onSearchChange(clearedGamesSearch(search))
    },
    onApplyPreset: (filters: FilterSnapshot) => {
      setSearchDraft(filters.search ?? "")
      onSearchChange(gamesSearchFromSnapshot(filters, search))
    },
    genres: genres.data?.items ?? [],
    columns,
    onColumnsChange: changeColumns,
  }

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-4 sm:p-6">
        <div className="flex shrink-0 flex-col pt-2">
          {!advanced && (
            <h1 className="self-center text-center text-lg font-semibold tracking-tight text-balance select-none sm:text-xl">
              What's happening on Roblox right now?
            </h1>
          )}
          <div
            className={cn(
              "flex w-full flex-wrap items-center gap-2",
              !advanced && "mt-4 max-w-2xl self-center"
            )}
          >
            <InputGroup
              size="lg"
              className="min-w-0 flex-1 basis-56 rounded-full"
            >
              <InputGroupAddon size="lg" className="pl-3">
                <Icons.Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                size="lg"
                placeholder="Search games..."
                aria-label="Search games"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
              />
              {searchDraft.length > 0 && (
                <InputGroupAddon
                  size="lg"
                  align="inline-end"
                  className="pr-2.5"
                >
                  <Button
                    variant="ghost"
                    size="xs"
                    iconOnly
                    aria-label="Clear search"
                    onClick={() => setSearchDraft("")}
                  >
                    <Icons.Close aria-hidden />
                  </Button>
                </InputGroupAddon>
              )}
            </InputGroup>
            <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
              <SheetTrigger
                render={
                  <Button variant="outline" size="sm" className="lg:hidden" />
                }
              >
                <Icons.Filters aria-hidden />
                Filters
              </SheetTrigger>
              <SheetContent
                side="right"
                showCloseButton={false}
                className="w-80 max-w-[85vw] gap-0 p-0"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Filters</SheetTitle>
                  <SheetDescription>
                    Refine the games index by search, genre, metrics, and dates.
                  </SheetDescription>
                </SheetHeader>
                <GamesFilterPanel
                  {...panelProps}
                  className="min-h-0 flex-1 rounded-none border-0 shadow-none"
                  headerAction={<DialogCloseButton />}
                />
              </SheetContent>
            </Sheet>
            <SegmentedControl
              ariaLabel="Results view"
              options={MODE_OPTIONS}
              value={search.mode}
              onValueChange={(mode) =>
                onSearchChange(patchGamesSearch(search, { mode }))
              }
            />
          </div>
          <div
            className={cn(
              "mt-4 flex flex-wrap items-center gap-1.5",
              !advanced && "justify-center"
            )}
          >
            {QUICK_SORTS.map((entry) => {
              const QuickSortIcon = entry.icon
              const active =
                search.sort === entry.sort && search.sortDirection === "desc"
              return (
                <Button
                  key={entry.sort}
                  variant={active ? "default" : "outline"}
                  size="sm"
                  className="rounded-full"
                  icon={<QuickSortIcon aria-hidden />}
                  onClick={() =>
                    onSearchChange(
                      patchGamesSearch(search, {
                        sort: entry.sort,
                        sortDirection: "desc",
                      })
                    )
                  }
                >
                  {entry.label}
                </Button>
              )
            })}
          </div>
        </div>

        <div className="mt-5 flex min-h-0 flex-1 flex-col">
          <QueryView
            query={list}
            loading={
              advanced ? (
                <GamesTableSkeleton columns={columns} />
              ) : (
                <div className="p-3">
                  <GameCardGridSkeleton />
                </div>
              )
            }
            empty={{
              when: (data) =>
                data.pages.every((page) => page.items.length === 0),
              view: (
                <StateView
                  icon={Icons.Search}
                  title="No games match"
                  description="Try a different search term or loosen the filters."
                />
              ),
            }}
          >
            {(data) => {
              const games = data.pages.flatMap((page) => page.items)
              return (
                <div
                  className={cn(
                    "flex min-h-0 flex-1 flex-col transition-opacity",
                    list.isPlaceholderData && "opacity-60"
                  )}
                >
                  {advanced ? (
                    <GamesTable
                      scrollRestorationId={GAMES_TABLE_SCROLL_RESTORATION_ID}
                      games={games}
                      columns={columns}
                      sort={search.sort}
                      sortDirection={search.sortDirection}
                      onSortChange={changeSort}
                      hasNextPage={list.hasNextPage}
                      isFetchingNextPage={list.isFetchingNextPage}
                      fetchNextPage={() => {
                        void list.fetchNextPage()
                      }}
                    />
                  ) : (
                    <InfiniteGameCardGrid
                      scrollRestorationId={GAMES_SCROLL_RESTORATION_ID}
                      games={games}
                      hasNextPage={list.hasNextPage}
                      isFetchingNextPage={list.isFetchingNextPage}
                      fetchNextPage={() => {
                        void list.fetchNextPage()
                      }}
                    />
                  )}
                </div>
              )
            }}
          </QueryView>
        </div>
      </div>

      <aside
        aria-label="Filters"
        className="hidden shrink-0 p-6 pl-0 lg:flex lg:w-84"
      >
        <GamesFilterPanel {...panelProps} />
      </aside>
    </div>
  )
}

export function GamesBrowseSkeleton() {
  return (
    <output className="flex h-full min-h-0 flex-col lg:flex-row">
      <span className="sr-only">Loading games...</span>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-4 sm:p-6">
        <div className="flex flex-col items-center pt-2">
          <Skeleton className="h-7 w-80 max-w-full" />
          <Skeleton className="mt-4 h-10 w-full max-w-xl rounded-full" />
          <Skeleton className="mt-4 h-7 w-96 max-w-full rounded-full" />
        </div>
        <div className="mt-5 min-h-0 flex-1 p-3">
          <GameCardGridSkeleton />
        </div>
      </div>
      <aside className="hidden shrink-0 p-6 pl-0 lg:flex lg:w-84">
        <Skeleton className="h-full w-full rounded-xl" />
      </aside>
    </output>
  )
}
