import { useState, type ComponentProps, type ReactNode } from "react"

interface FallbackImageProps extends Omit<
  ComponentProps<"img">,
  "alt" | "onError" | "src"
> {
  sources: readonly (string | null)[]
  fallback: ReactNode
}

export function FallbackImage({
  sources,
  fallback,
  ...imageProps
}: FallbackImageProps) {
  const [failedSources, setFailedSources] = useState<ReadonlySet<string>>(
    () => new Set()
  )
  const source =
    sources.find(
      (candidate) => candidate !== null && !failedSources.has(candidate)
    ) ?? null

  if (source === null) return fallback

  return (
    <img
      {...imageProps}
      src={source}
      alt=""
      onError={() =>
        setFailedSources((previous) => new Set(previous).add(source))
      }
    />
  )
}
