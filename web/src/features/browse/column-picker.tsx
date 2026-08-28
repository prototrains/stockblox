import { Button } from "@web/components/ui/button"
import {
  DEFAULT_TABLE_COLUMNS,
  TABLE_COLUMNS,
  type TableColumnId,
} from "@web/features/browse/table-columns"

interface ColumnPickerSectionProps {
  columns: readonly TableColumnId[]
  onColumnsChange: (columns: readonly TableColumnId[]) => void
}

function sameColumns(
  left: readonly TableColumnId[],
  right: readonly TableColumnId[]
): boolean {
  return (
    left.length === right.length &&
    left.every((columnId, index) => columnId === right[index])
  )
}

export function ColumnPickerSection({
  columns,
  onColumnsChange,
}: ColumnPickerSectionProps) {
  function toggleColumn(columnId: TableColumnId) {
    const shown = columns.includes(columnId)
    onColumnsChange(
      TABLE_COLUMNS.filter((column) =>
        column.id === columnId ? !shown : columns.includes(column.id)
      ).map((column) => column.id)
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between">
        <span className="text-sm font-medium select-none">Columns</span>
        <Button
          variant="ghost"
          size="xs"
          disabled={sameColumns(columns, DEFAULT_TABLE_COLUMNS)}
          onClick={() => onColumnsChange(DEFAULT_TABLE_COLUMNS)}
        >
          Reset
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {TABLE_COLUMNS.map((column) => {
          const shown = columns.includes(column.id)
          return (
            <Button
              key={column.id}
              variant={shown ? "secondary" : "outline"}
              size="xs"
              className="rounded-full"
              aria-pressed={shown}
              onClick={() => toggleColumn(column.id)}
            >
              {column.label}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
