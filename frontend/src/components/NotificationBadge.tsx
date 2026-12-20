/** Notification badge component (Phase 5). */

import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { apiClient } from "@/lib/api"

interface NotificationBadgeProps {
  className?: string
}

function NotificationBadge({ className = "" }: NotificationBadgeProps) {
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    let active = true
    const fetchUnreadCount = async () => {
      if (!localStorage.getItem("access_token")) return
      try {
        const response = await apiClient.get<{ unread_count: number }>(
          "/api/notifications/unread-count"
        )
        if (active) setUnreadCount(response.data.unread_count)
      } catch {
        // Keep current count on transient failure
      }
    }

    fetchUnreadCount()
    const onNotificationsUpdated = () => {
      fetchUnreadCount()
    }
    window.addEventListener("harvik:notifications-updated", onNotificationsUpdated)
    const interval = window.setInterval(fetchUnreadCount, 15000)
    return () => {
      active = false
      window.removeEventListener("harvik:notifications-updated", onNotificationsUpdated)
      window.clearInterval(interval)
    }
  }, [])

  return (
    <Link
      to="/notifications"
      aria-label={`Notifications (${unreadCount} unread)`}
      className={`relative p-2 rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <span aria-hidden="true">🔔</span>
      {unreadCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  )
}

export default NotificationBadge
