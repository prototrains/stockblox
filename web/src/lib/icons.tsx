import {
  IconAdjustmentsHorizontalFilled,
  IconAlertTriangleFilled,
  IconArrowLeft,
  IconBoltFilled,
  IconBookmark,
  IconBookmarkFilled,
  IconBriefcaseFilled,
  IconCalendarPlus,
  IconCaretLeftFilled,
  IconCaretRightFilled,
  IconCategoryFilled,
  IconChartDots3Filled,
  IconChartLine,
  IconCheck,
  IconChevronRightFilled,
  IconClockFilled,
  IconCopy,
  IconCreditCardFilled,
  IconDeviceGamepad2Filled,
  IconDots,
  IconExternalLinkFilled,
  IconEye,
  IconEyeFilled,
  IconEyeOff,
  IconFolderFilled,
  IconFolderPlus,
  IconHash,
  IconKeyFilled,
  IconLockFilled,
  IconLogout,
  IconMailFilled,
  IconMicrophoneFilled,
  IconPencilFilled,
  IconPlus,
  IconRefresh,
  IconRocket,
  IconSearch,
  IconSelector,
  IconSend,
  IconSettingsFilled,
  IconShare,
  IconSortAscending,
  IconSortDescending,
  IconSparklesFilled,
  IconStarFilled,
  IconTargetArrow,
  IconThumbDownFilled,
  IconThumbUpFilled,
  IconTrash,
  IconTrendingDown,
  IconTrendingUp,
  IconTrophyFilled,
  IconUserCircle,
  IconUserFilled,
  IconUsers,
  IconXFilled,
} from "@tabler/icons-react"
import type { SVGProps } from "react"
import {
  siDiscord,
  siFacebook,
  siGoogle,
  siTwitch,
  siX,
  siYoutube,
} from "simple-icons"

function brandIcon(path: string) {
  return function BrandIcon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
        <path d={path} />
      </svg>
    )
  }
}

const BrandDiscord = brandIcon(siDiscord.path)
const BrandFacebook = brandIcon(siFacebook.path)
const BrandGoogle = brandIcon(siGoogle.path)
const BrandTwitch = brandIcon(siTwitch.path)
const BrandTwitter = brandIcon(siX.path)
const BrandYouTube = brandIcon(siYoutube.path)

function RobloxVerifiedBadge(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="2 2 28 28"
      fill="none"
      {...props}
    >
      <path
        d="M7.71897 4.48022C8.00434 3.41518 9.09906 2.78315 10.1641 3.06852L27.5198 7.71897C28.5848 8.00434 29.2169 9.09906 28.9315 10.1641L24.281 27.5198C23.9957 28.5848 22.9009 29.2169 21.8359 28.9315L4.48022 24.281C3.41518 23.9957 2.78315 22.9009 3.06852 21.8359L7.71897 4.48022Z"
        fill="var(--color-roblox)"
      />
      <path
        d="M21.7071 13.7071C22.0976 13.3166 22.0976 12.6834 21.7071 12.2929C21.3166 11.9024 20.6834 11.9024 20.2929 12.2929L14 18.5858L11.7071 16.2929C11.3166 15.9024 10.6834 15.9024 10.2929 16.2929C9.90237 16.6834 9.90237 17.3166 10.2929 17.7071L13.2929 20.7071C13.6834 21.0976 14.3166 21.0976 14.7071 20.7071L21.7071 13.7071Z"
        fill="white"
      />
    </svg>
  )
}

export const Icons = {
  Account: IconUserCircle,
  Alert: IconAlertTriangleFilled,
  ArrowLeft: IconArrowLeft,
  Bolt: IconBoltFilled,
  Bookmark: IconBookmark,
  BookmarkFilled: IconBookmarkFilled,
  Briefcase: IconBriefcaseFilled,
  CalendarPlus: IconCalendarPlus,
  CaretLeft: IconCaretLeftFilled,
  CaretRight: IconCaretRightFilled,
  Chart: IconChartLine,
  ChartDots: IconChartDots3Filled,
  Check: IconCheck,
  ChevronRight: IconChevronRightFilled,
  Clock: IconClockFilled,
  Close: IconXFilled,
  Copy: IconCopy,
  CreditCard: IconCreditCardFilled,
  Discord: BrandDiscord,
  Dots: IconDots,
  Edit: IconPencilFilled,
  ExternalLink: IconExternalLinkFilled,
  Eye: IconEye,
  EyeFilled: IconEyeFilled,
  EyeOff: IconEyeOff,
  Facebook: BrandFacebook,
  Filters: IconAdjustmentsHorizontalFilled,
  Folder: IconFolderFilled,
  FolderPlus: IconFolderPlus,
  Gamepad: IconDeviceGamepad2Filled,
  Genre: IconCategoryFilled,
  Google: BrandGoogle,
  Hash: IconHash,
  Key: IconKeyFilled,
  Lock: IconLockFilled,
  Logout: IconLogout,
  Microphone: IconMicrophoneFilled,
  Mail: IconMailFilled,
  Plus: IconPlus,
  Refresh: IconRefresh,
  RobloxVerified: RobloxVerifiedBadge,
  Rocket: IconRocket,
  Search: IconSearch,
  Selector: IconSelector,
  Send: IconSend,
  Settings: IconSettingsFilled,
  Share: IconShare,
  Sort: IconSortDescending,
  SortAscending: IconSortAscending,
  Sparkles: IconSparklesFilled,
  Star: IconStarFilled,
  Target: IconTargetArrow,
  ThumbDown: IconThumbDownFilled,
  ThumbUp: IconThumbUpFilled,
  Trash: IconTrash,
  TrendingDown: IconTrendingDown,
  TrendingUp: IconTrendingUp,
  Trophy: IconTrophyFilled,
  Twitch: BrandTwitch,
  Twitter: BrandTwitter,
  User: IconUserFilled,
  Users: IconUsers,
  YouTube: BrandYouTube,
} as const

export type IconComponent = (typeof Icons)[keyof typeof Icons]
