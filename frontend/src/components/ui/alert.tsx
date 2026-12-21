import * as React from "react"
import { cn } from "@/lib/utils"

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "destructive" | "info" | "success" | "warning" | "secondary"
}

const variants: Record<NonNullable<AlertProps["variant"]>, string> = {
  default: "bg-white border-slate-200 text-slate-800",
  destructive: "bg-rose-50 border-rose-200 text-rose-900",
  info: "bg-blue-50 border-blue-200 text-blue-900",
  success: "bg-emerald-50 border-emerald-200 text-emerald-900",
  warning: "bg-amber-50 border-amber-200 text-amber-900",
  secondary: "bg-slate-100 border-slate-200 text-slate-700",
}

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <div
        ref={ref}
        role="alert"
        className={cn(
          "relative rounded-lg border px-4 py-3 text-sm font-medium shadow-xs",
          variants[variant],
          className
        )}
        {...props}
      />
    )
  }
)
Alert.displayName = "Alert"
