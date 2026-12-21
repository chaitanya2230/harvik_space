import React from "react"
import { Label } from "./label"
import { cn } from "@/lib/utils"

interface FormFieldProps {
  id: string
  label: string
  hint?: string
  error?: string | null
  required?: boolean
  children: React.ReactNode
  className?: string
}

export function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-0.5">
        <Label htmlFor={id}>{label}</Label>
        {required && (
          <span className="text-xs font-medium text-rose-600 leading-5" aria-hidden="true">
            *
          </span>
        )}
      </div>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </div>
  )
}
