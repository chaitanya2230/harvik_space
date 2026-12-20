/** Notifications page (Phase 5). */

import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { apiClient, extractApiError, NotificationItem } from "@/lib/api"

function NotificationsPage() {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchNotifications = async () => {
    try {
      const response = await apiClient.get<NotificationItem[]>("/api/notifications")
      setNotifications(response.data)
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load notifications"))
    } finally {
      setLoading(false)
    }
  }

  const markAsRead = async (notificationId: number) => {
    try {
      await apiClient.post(`/api/notifications/${notificationId}/read`, {})
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      )
      window.dispatchEvent(new Event("harvik:notifications-updated"))
    } catch (err) {
      setError(extractApiError(err, "Failed to mark notification as read"))
    }
  }

  const markAllAsRead = async () => {
    try {
      await apiClient.post("/api/notifications/read-all", {})
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
      window.dispatchEvent(new Event("harvik:notifications-updated"))
    } catch (err) {
      setError(extractApiError(err, "Failed to mark notifications as read"))
    }
  }

  useEffect(() => {
    fetchNotifications()
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-2 text-sm text-gray-600">Loading notifications...</p>
        </div>
      </div>
    )
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
          <p className="text-sm text-gray-600 mt-0.5">{unreadCount} unread</p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllAsRead}>
            Mark all as read
          </Button>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {notifications.length === 0 ? (
        <div className="bg-white p-8 rounded-lg border border-gray-200 text-center">
          <p className="text-sm text-gray-500">No notifications yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm divide-y divide-gray-100">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${
                !n.is_read ? "bg-blue-50/70" : "bg-white"
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700 capitalize">
                    {n.type.replace("_", " ")}
                  </span>
                  <h3 className={`text-sm ${!n.is_read ? "font-semibold text-gray-900" : "text-gray-700"}`}>
                    {n.title}
                  </h3>
                </div>
                {n.content && <p className="text-xs text-gray-600">{n.content}</p>}
                <p className="text-[11px] text-gray-400">
                  {new Date(n.created_at).toLocaleString()}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.related_entity_type === "meeting" && n.related_entity_id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/meetings")}
                  >
                    View
                  </Button>
                )}
                {n.related_entity_type === "conversation" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/chat")}
                  >
                    Open Chat
                  </Button>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markAsRead(n.id)}
                    className="text-xs text-primary hover:underline"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default NotificationsPage
