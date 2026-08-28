import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import type { FilterSnapshot } from "@shared/filters"
import { Button } from "@web/components/ui/button"
import { Input } from "@web/components/ui/input"
import {
  presetsQuery,
  useCreatePreset,
  useDeletePreset,
  type FilterPreset,
} from "@web/features/browse/queries"
import { Icons } from "@web/lib/icons"

const MAX_PRESET_NAME_LENGTH = 80

interface FilterPresetsSectionProps {
  filters: FilterSnapshot
  onApply: (filters: FilterSnapshot) => void
}

export function FilterPresetsSection({
  filters,
  onApply,
}: FilterPresetsSectionProps) {
  const presets = useQuery(presetsQuery())
  const createPreset = useCreatePreset()
  const deletePreset = useDeletePreset()
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState("")
  const trimmedName = name.trim()
  const items = presets.data?.items ?? []

  function saveCurrentFilters() {
    if (trimmedName.length === 0) return
    createPreset.mutate(
      { name: trimmedName, filters },
      {
        onSuccess: () => {
          toast.success("Filter preset saved")
          setNaming(false)
          setName("")
        },
        onError: () => toast.error("Could not save the preset"),
      }
    )
  }

  function applyPreset(preset: FilterPreset) {
    onApply(preset.filters)
    toast(`Applied preset "${preset.name}"`)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-6 items-center justify-between">
        <span className="text-sm font-medium select-none">Saved presets</span>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setNaming((previous) => !previous)}
        >
          {naming ? "Cancel" : "Save current"}
        </Button>
      </div>

      {naming && (
        <div className="flex gap-1.5">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              saveCurrentFilters()
            }}
            placeholder="Preset name"
            aria-label="Preset name"
            maxLength={MAX_PRESET_NAME_LENGTH}
          />
          <Button
            size="sm"
            onClick={saveCurrentFilters}
            disabled={trimmedName.length === 0}
            loading={createPreset.isPending}
          >
            Save
          </Button>
        </div>
      )}

      {presets.isError ? (
        <p className="text-muted text-xs select-none">
          Presets are unavailable right now.
        </p>
      ) : items.length === 0 ? (
        <p className="text-muted text-xs select-none">
          Save the current filters to reapply them later.
        </p>
      ) : (
        <div className="flex flex-col gap-0.5">
          {items.map((preset) => (
            <div key={preset.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyPreset(preset)}
                className="focus-visible:ring-ring/50 flex-1 truncate rounded-md px-2 py-1 text-left text-xs font-medium outline-hidden transition-colors select-none hover:bg-white/5 focus-visible:ring-3"
              >
                {preset.name}
              </button>
              <Button
                variant="ghost"
                size="xs"
                iconOnly
                aria-label={`Delete preset ${preset.name}`}
                loading={
                  deletePreset.isPending && deletePreset.variables === preset.id
                }
                disabled={
                  deletePreset.isPending && deletePreset.variables !== preset.id
                }
                onClick={() =>
                  deletePreset.mutate(preset.id, {
                    onError: () => toast.error("Could not delete the preset"),
                  })
                }
              >
                <Icons.Close aria-hidden />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
