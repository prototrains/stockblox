import { useLayoutEffect, useState, type RefObject } from "react"

const DEFAULT_COLUMN_COUNT = 3

const COLUMN_BREAKPOINTS = [
  { minWidth: 1050, columns: 4 },
  { minWidth: 790, columns: 3 },
  { minWidth: 520, columns: 2 },
] as const

function columnsForWidth(width: number): number {
  for (const breakpoint of COLUMN_BREAKPOINTS) {
    if (width >= breakpoint.minWidth) return breakpoint.columns
  }
  return 1
}

export function useColumnCount(
  elementRef: RefObject<HTMLElement | null>,
  initialColumns = DEFAULT_COLUMN_COUNT
): number {
  const [columns, setColumns] = useState(initialColumns)

  useLayoutEffect(() => {
    const element = elementRef.current
    if (element === null) return undefined
    const measure = () => setColumns(columnsForWidth(element.clientWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [elementRef])

  return columns
}
