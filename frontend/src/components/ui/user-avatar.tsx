import { Users } from "lucide-react"
import { cn } from "@/lib/utils"

interface UserAvatarProps {
  name?: string | null
  isGroup?: boolean
  size?: "xs" | "sm" | "md" | "lg" | "xl"
  tone?: "blue" | "slate" | "indigo" | "emerald"
  className?: string
}

const sizeClasses: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
  xl: "h-14 w-14 text-lg",
}

const toneClasses: Record<NonNullable<UserAvatarProps["tone"]>, string> = {
  blue: "bg-blue-600 text-white",
  slate: "bg-slate-700 text-white",
  indigo: "bg-indigo-600 text-white",
  emerald: "bg-emerald-600 text-white",
}

function getInitials(name?: string | null): string {
  const cleaned = (name || "").trim()
  if (!cleaned) return "U"
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length >= 2 && parts[0] && parts[parts.length - 1]) {
    return `${parts[0].charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase()
  }
  return cleaned.charAt(0).toUpperCase()
}

export function UserAvatar({
  name,
  isGroup = false,
  size = "md",
  tone,
  className,
}: UserAvatarProps) {
  const resolvedTone = tone ?? (isGroup ? "indigo" : "blue")
  return (
    <div
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        sizeClasses[size],
        toneClasses[resolvedTone],
        className
      )}
    >
      {isGroup ? (
        <Users className={size === "xs" || size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} />
      ) : (
        getInitials(name)
      )}
    </div>
  )
}
