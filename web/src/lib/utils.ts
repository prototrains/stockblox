import { clsx, type ClassValue } from "clsx"
import type { CSSProperties } from "react"
import { extendTailwindMerge } from "tailwind-merge"

export type CssVarStyle = CSSProperties & Record<`--${string}`, string | number>

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["2xs", "2sm"] }],
    },
  },
})

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
