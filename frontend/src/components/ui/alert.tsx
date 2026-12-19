import * as React from "react"

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "destructive" | "info" | "success" | "warning" | "secondary"
}

const variants: Record<string, string> = {
  default: "bg-background text-foreground",
  destructive: "bg-destructive text-destructive-foreground",
  info: "bg-blue-50 text-blue-900",
  success: "bg-green-50 text-green-900",
  warning: "bg-amber-50 text-amber-900",
  secondary: "bg-gray-100 text-gray-700",
}

export const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return (
      <div
        ref={ref}
        role="alert"
        className={`relative rounded-lg border p-4 ${variants[variant]} ${className || ""}`}
        {...props}
      />
    )
  }
)
Alert.displayName = "Alert"