import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Bell } from "lucide-react"
import { apiClient } from "@/lib/api"
import { useOptionalRealtime } from "@/lib/realtime"
import { cn } from "@/lib/utils"

interface NotificationBadgeProps {
  className?: string
}

function NotificationBadge({ className }: NotificationBadgeProps) {
  const realtime = useOptionalRealtime()
  const [fallbackCount, setFallbackCount] = useState(0)

  useEffect(() => {
    if (realtime) return
    let active = true
    const fetchUnreadCount = async () => {
      if (!localStorage.getItem("access_token")) return
      try {
        const response = await apiClient.get<{ unread_count: number }>(
          "/api/notifications/unread-count"
        )
        if (active) setFallbackCount(response.data.unread_count)
      } catch {
        // Keep current count on transient failure
      }
    }

    void fetchUnreadCount()
    const onNotificationsUpdated = () => {
      void fetchUnreadCount()
    }
    window.addEventListener("harvik:notifications-updated", onNotificationsUpdated)
    return () => {
      active = false
      window.removeEventListener("harvik:notifications-updated", onNotificationsUpdated)
    }
  }, [realtime])

  const unreadCount = realtime ? realtime.unreadNotificationCount : fallbackCount

  return (
    <Link
      to="/notifications"
      aria-label={`Notifications (${unreadCount} unread)`}
      className={cn(
        "relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-semibold tabular-nums flex items-center justify-center ring-2 ring-white">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  )
}

export default NotificationBadge
