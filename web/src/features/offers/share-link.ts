import { toast } from "sonner"

const APP_ORIGIN = window.location.origin

export function offerShareUrl(publicId: string): string {
  return `${APP_ORIGIN}/offers/${publicId}`
}

export function copyOfferShareLink(publicId: string): void {
  void navigator.clipboard
    .writeText(offerShareUrl(publicId))
    .then(() => toast.success("Share link copied"))
    .catch(() => toast.error("Copy failed. Select and copy the link manually."))
}
