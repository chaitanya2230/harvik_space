import { Bell, Calendar, Check, MessageSquare, Video } from "lucide-react"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/ui/status-badge"
import { NotificationItem as NotificationRecord } from "@/lib/api"
import { cn } from "@/lib/utils"

interface NotificationItemProps {
  notification: NotificationRecord
  onMarkAsRead: (notificationId: number) => void
  onOpenRelated?: (notification: NotificationRecord) => void
}

function getTypeMeta(type: string) {
  const key = type.toLowerCase()
  if (key.includes("invitation") || key.includes("meeting")) {
    return {
      icon: Calendar,
      label: key.replace("_", " "),
      iconBg: "bg-blue-50 text-blue-600 border-blue-100",
    }
  }
  if (key.includes("message")) {
    return {
      icon: MessageSquare,
      label: "message",
      iconBg: "bg-indigo-50 text-indigo-600 border-indigo-100",
    }
  }
  if (key.includes("call") || key.includes("room")) {
    return {
      icon: Video,
      label: key.replace("_", " "),
      iconBg: "bg-emerald-50 text-emerald-600 border-emerald-100",
    }
  }
  return {
    icon: Bell,
    label: type.replace("_", " "),
    iconBg: "bg-slate-100 text-slate-600 border-slate-200",
  }
}

export function NotificationItem({
  notification,
  onMarkAsRead,
  onOpenRelated,
}: NotificationItemProps) {
  const meta = getTypeMeta(notification.type)
  const Icon = meta.icon

  return (
    <div
      className={cn(
        "p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 transition-colors",
        !notification.is_read ? "bg-blue-50/45" : "bg-white hover:bg-slate-50/60"
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
            meta.iconBg
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {!notification.is_read && (
              <span
                className="h-2 w-2 rounded-full bg-blue-600 shrink-0"
                title="Unread notification"
              />
            )}
            <StatusBadge status={meta.label} tone="neutral" className="capitalize text-[11px]" />
            <h3
              className={cn(
                "text-sm truncate",
                !notification.is_read ? "font-semibold text-slate-900" : "font-medium text-slate-700"
              )}
            >
              {notification.title}
            </h3>
          </div>
          {notification.content && (
            <p className="text-xs text-slate-600 leading-relaxed">{notification.content}</p>
          )}
          <p className="text-[11px] text-slate-400 tabular-nums">
            {new Date(notification.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 sm:pl-4">
        {notification.related_entity_type === "meeting" &&
          notification.related_entity_id &&
          onOpenRelated && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOpenRelated(notification)}
            >
              View
            </Button>
          )}
        {notification.related_entity_type === "conversation" && onOpenRelated && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenRelated(notification)}
          >
            Open Chat
          </Button>
        )}
        {!notification.is_read && (
          <button
            type="button"
            onClick={() => onMarkAsRead(notification.id)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Mark read
          </button>
        )}
      </div>
    </div>
  )
}

export default NotificationItem
