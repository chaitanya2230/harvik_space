import React from "react"
import { cn } from "@/lib/utils"

export type BadgeTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral"

const toneClasses: Record<BadgeTone, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
  info: "bg-blue-50 text-blue-700 border-blue-200",
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
}

const dotClasses: Record<BadgeTone, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-blue-600",
  neutral: "bg-slate-400",
}

function inferTone(status: string): BadgeTone {
  const key = status.trim().toLowerCase()
  if (["active", "healthy", "accepted", "live", "connected", "online"].includes(key)) {
    return "success"
  }
  if (["scheduled", "pending", "reconnecting", "warning", "unavailable"].includes(key)) {
    return "warning"
  }
  if (["cancelled", "declined", "inactive", "error", "failed", "disconnected"].includes(key)) {
    return "danger"
  }
  if (["admin", "host"].includes(key)) {
    return "info"
  }
  return "neutral"
}

interface StatusBadgeProps {
  status: string
  tone?: BadgeTone
  showDot?: boolean
  className?: string
  children?: React.ReactNode
}

export function StatusBadge({
  status,
  tone,
  showDot = false,
  className,
  children,
}: StatusBadgeProps) {
  const resolved = tone ?? inferTone(status)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        toneClasses[resolved],
        className
      )}
    >
      {showDot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotClasses[resolved])}
          aria-hidden="true"
        />
      )}
      <span>{children ?? status}</span>
    </span>
  )
}
