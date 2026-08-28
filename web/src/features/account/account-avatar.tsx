import { useRef, type ChangeEvent } from "react"
import { toast } from "sonner"

import { FallbackImage } from "@web/components/shared/fallback-image"
import {
  useAvatarImageUrl,
  useUploadAvatar,
} from "@web/features/account/queries"
import { apiErrorMessage } from "@web/lib/api/errors"
import { Icons } from "@web/lib/icons"
import { cn } from "@web/lib/utils"

const MAX_AVATAR_MEGABYTES = 10
const MAX_AVATAR_BYTES = MAX_AVATAR_MEGABYTES * 1024 * 1024

export function AccountAvatar({ userId }: { userId: string }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const upload = useUploadAvatar()
  const avatarUrl = useAvatarImageUrl(userId)

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (file === undefined) return
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error(`Image must be under ${MAX_AVATAR_MEGABYTES} MB.`)
      return
    }
    upload.mutate(file, {
      onSuccess: () => toast.success("Avatar updated"),
      onError: (error) => toast.error(apiErrorMessage(error)),
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={upload.isPending}
        aria-label="Change avatar"
        className="group/avatar focus-visible:ring-ring/50 relative size-16 shrink-0 overflow-hidden rounded-2xl border bg-white/8 outline-hidden transition-[border-color,box-shadow] hover:border-white/25 focus-visible:ring-3"
      >
        <FallbackImage
          sources={[avatarUrl]}
          fallback={
            <span className="text-muted flex size-full items-center justify-center">
              <Icons.Account className="size-8" aria-hidden />
            </span>
          }
          className="size-full object-cover"
        />
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center bg-black/55 text-white transition-opacity",
            upload.isPending
              ? "opacity-100"
              : "opacity-0 group-hover/avatar:opacity-100"
          )}
        >
          <Icons.Edit className="size-4.5" aria-hidden />
        </span>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Upload a new avatar image"
        onChange={handleFileChange}
      />
    </>
  )
}
