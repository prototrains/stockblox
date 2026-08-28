import banner from "@web/assets/brand/banner.png?w=320;480;640&format=avif&as=img"
import { cn } from "@web/lib/utils"

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <img
      src={banner.src}
      srcSet={banner.srcset}
      alt="Acquiblox"
      className={cn("object-contain", className)}
      decoding="async"
      draggable={false}
    />
  )
}
