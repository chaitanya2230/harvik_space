import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Bell, CheckCheck } from "lucide-react"

import NotificationItemCard from "@/components/NotificationItem"
import {
  Alert,
  Button,
  EmptyState,
  LoadingState,
  PageHeader,
} from "@/components/ui"
import { apiClient, extractApiError, NotificationItem } from "@/lib/api"
import { useOptionalRealtime } from "@/lib/realtime"

function NotificationsPage() {
  const navigate = useNavigate()
  const realtime = useOptionalRealtime()
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all")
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

  const handleOpenRelated = (n: NotificationItem) => {
    if (n.related_entity_type === "meeting" && n.related_entity_id) {
      navigate(
        n.type === "invitation" ||
          (n.type === "meeting_invitation" && n.content?.toLowerCase().includes("invited"))
          ? "/invitations"
          : "/meetings"
      )
      return
    }
    if (n.related_entity_type === "conversation") {
      navigate(n.related_entity_id ? `/chat?conv=${n.related_entity_id}` : "/chat")
    }
  }

  useEffect(() => {
    void fetchNotifications()
  }, [])

  useEffect(() => {
    if (!realtime) return
    return realtime.subscribeEvents((evt) => {
      if (evt.event !== "notification" || typeof evt.id !== "number") return
      const incomingId = evt.id
      const item: NotificationItem = {
        id: incomingId,
        user_id: 0,
        type: evt.type || "info",
        title: evt.title || "Notification",
        content: evt.content ?? null,
        is_read: evt.is_read ?? false,
        read_at: null,
        related_entity_type: evt.related_entity_type ?? null,
        related_entity_id: evt.related_entity_id ?? null,
        created_at: evt.created_at || new Date().toISOString(),
      }
      setNotifications((prev) =>
        prev.some((n) => n.id === incomingId) ? prev : [item, ...prev]
      )
    })
  }, [realtime])

  if (loading) {
    return <LoadingState label="Loading notifications..." />
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length
  const visibleNotifications =
    filterMode === "unread" ? notifications.filter((n) => !n.is_read) : notifications

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <PageHeader
        title="Notifications"
        description={`${unreadCount} unread`}
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              {(["all", "unread"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                    filterMode === mode
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllAsRead}>
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                Mark all as read
              </Button>
            )}
          </div>
        }
      />

      {error && <Alert variant="destructive">{error}</Alert>}

      {visibleNotifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filterMode === "unread" ? "No unread notifications" : "No notifications yet"}
          description="Real-time alerts for new messages and meeting invitations will appear here."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs divide-y divide-slate-100 overflow-hidden">
          {visibleNotifications.map((n) => (
            <NotificationItemCard
              key={n.id}
              notification={n}
              onMarkAsRead={(id) => void markAsRead(id)}
              onOpenRelated={handleOpenRelated}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default NotificationsPage
