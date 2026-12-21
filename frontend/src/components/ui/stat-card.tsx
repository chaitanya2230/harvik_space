import React from "react"
import { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: React.ReactNode
  helper?: string
  icon?: LucideIcon
  tone?: "blue" | "emerald" | "amber" | "slate"
  onClick?: () => void
  className?: string
}

const iconTones: Record<NonNullable<StatCardProps["tone"]>, string> = {
  blue: "bg-blue-50 text-blue-700 border-blue-100",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
  amber: "bg-amber-50 text-amber-700 border-amber-100",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
}

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = "slate",
  onClick,
  className,
}: StatCardProps) {
  const interactive = typeof onClick === "function"
  const Comp = interactive ? "button" : "div"

  return (
    <Comp
      {...(interactive ? { type: "button" as const, onClick } : {})}
      className={cn(
        "w-full text-left bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs transition-all",
        interactive &&
          "hover:border-slate-300 hover:shadow-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
          {helper && (
            <p className="mt-1 text-xs text-slate-500 truncate">{helper}</p>
          )}
        </div>
        {Icon && (
          <div
            className={cn(
              "w-9 h-9 rounded-lg border flex items-center justify-center shrink-0",
              iconTones[tone]
            )}
            aria-hidden="true"
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
    </Comp>
  )
}
