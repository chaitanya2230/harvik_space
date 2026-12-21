import React, { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

export interface DropdownMenuItem {
  label: string
  icon?: React.ReactNode
  onClick: () => void
  destructive?: boolean
  dividerAbove?: boolean
}

interface DropdownMenuProps {
  trigger: (props: {
    open: boolean
    toggle: () => void
  }) => React.ReactNode
  header?: React.ReactNode
  items: DropdownMenuItem[]
  align?: "left" | "right"
  className?: string
  menuClassName?: string
}

export function DropdownMenu({
  trigger,
  header,
  items,
  align = "right",
  className,
  menuClassName,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
      }
    }

    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("mousedown", onMouseDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("mousedown", onMouseDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      {trigger({ open, toggle: () => setOpen((prev) => !prev) })}
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute top-full mt-2 w-60 rounded-xl border border-slate-200 bg-white py-1.5 shadow-overlay z-40",
            align === "right" ? "right-0" : "left-0",
            menuClassName
          )}
        >
          {header && (
            <div className="border-b border-slate-100 px-3.5 py-2.5">{header}</div>
          )}
          <div className="py-1">
            {items.map((item) => (
              <React.Fragment key={item.label}>
                {item.dividerAbove && <div className="my-1 border-t border-slate-100" />}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    item.onClick()
                  }}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:bg-slate-50",
                    item.destructive
                      ? "text-rose-600 hover:bg-rose-50"
                      : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  {item.icon && (
                    <span className="shrink-0 opacity-80" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <span>{item.label}</span>
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
