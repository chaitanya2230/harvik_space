import { Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface LoadingStateProps {
  label?: string
  compact?: boolean
  className?: string
}

export function LoadingState({
  label = "Loading...",
  compact = false,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center justify-center",
        compact ? "py-6" : "py-16",
        className
      )}
    >
      <div className="flex flex-col items-center gap-2.5 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" aria-hidden="true" />
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  )
}
