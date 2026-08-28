import { useLayoutEffect, useRef, useState } from "react"

interface ElementSize {
  width: number
  height: number
}

const UNMEASURED: ElementSize = { width: 0, height: 0 }

export function useElementSize<Target extends HTMLElement>() {
  const elementRef = useRef<Target | null>(null)
  const [size, setSize] = useState<ElementSize>(UNMEASURED)

  useLayoutEffect(() => {
    const element = elementRef.current
    if (element === null) return undefined
    const observer = new ResizeObserver((entries) => {
      const [entry] = entries
      if (entry === undefined) return
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return { elementRef, width: size.width, height: size.height }
}
