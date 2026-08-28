import { HexColorInput, HexColorPicker } from "react-colorful"

import { Button } from "@web/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@web/components/ui/popover"

interface ColorPickerProps {
  id: string
  value: string
  onValueChange: (value: string) => void
}

function ColorPicker({ id, value, onValueChange }: ColorPickerProps) {
  return (
    <Popover>
      <PopoverTrigger render={<Button id={id} variant="outline" size="sm" />}>
        <span
          aria-hidden
          className="size-3.5 shrink-0 rounded-full border border-white/15"
          style={{ backgroundColor: value }}
        />
        <span className="font-mono tracking-wide uppercase">{value}</span>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto [&_.react-colorful]:h-44 [&_.react-colorful]:w-52"
      >
        <HexColorPicker color={value} onChange={onValueChange} />
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-7 shrink-0 rounded-md border border-white/15"
            style={{ backgroundColor: value }}
          />
          <HexColorInput
            color={value}
            onChange={onValueChange}
            prefixed
            size={1}
            aria-label="Hex color value"
            className="focus-visible:border-ring focus-visible:ring-ring/50 text-2sm h-7 w-full min-w-0 rounded-md border border-white/15 bg-white/4 px-2.5 font-mono uppercase outline-hidden focus-visible:ring-3"
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { ColorPicker }
