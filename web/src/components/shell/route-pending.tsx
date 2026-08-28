import { Spinner } from "@web/components/ui/spinner"

export function RoutePending() {
  return (
    <div className="flex min-h-100 w-full flex-1 items-center justify-center">
      <Spinner />
    </div>
  )
}
