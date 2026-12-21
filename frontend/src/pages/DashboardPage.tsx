import axios from "axios"
import React, { useCallback, useEffect, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate } from "react-router-dom"
import {
  ArrowRight,
  Bell,
  Calendar,
  Mail,
  MessageSquare,
  Plus,
  Video,
} from "lucide-react"

import {
  Alert,
  Button,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
  UserAvatar,
} from "@/components/ui"
import {
  apiClient,
  ConversationItem,
  extractApiError,
  InvitationItem,
  MeetingItem,
  NotificationItem,
} from "@/lib/api"
import { RootState } from "@/redux/store"

function DashboardPage() {
  const navigate = useNavigate()
  const { user } = useSelector((state: RootState) => state.auth)

  const [meetings, setMeetings] = useState<MeetingItem[]>([])
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [invitations, setInvitations] = useState<InvitationItem[]>([])
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [quickOpen, setQuickOpen] = useState(false)
  const [quickTitle, setQuickTitle] = useState("")
  const [quickStart, setQuickStart] = useState("")
  const [creating, setCreating] = useState(false)
  const [quickError, setQuickError] = useState<string | null>(null)

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    try {
      const [mRes, cRes, iRes, nRes, listNotifRes] = await Promise.all([
        apiClient.get<MeetingItem[]>("/api/meetings", { signal }),
        apiClient.get<ConversationItem[]>("/api/conversations", { signal }),
        apiClient.get<InvitationItem[]>("/api/invitations?include_responded=false", { signal }),
        apiClient.get<{ unread_count: number }>("/api/notifications/unread-count", { signal }),
        apiClient.get<NotificationItem[]>("/api/notifications?limit=5", { signal }),
      ])
      setMeetings(mRes.data.filter((m) => m.status === "scheduled" || m.status === "active"))
      setConversations(cRes.data)
      setInvitations(iRes.data)
      setUnreadNotifications(nRes.data.unread_count)
      setNotifications(listNotifRes.data)
      setError(null)
    } catch (err) {
      if (axios.isCancel(err)) return
      setError(extractApiError(err, "Failed to load dashboard summary"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadDashboard(controller.signal)
    return () => {
      controller.abort()
    }
  }, [loadDashboard])

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickTitle.trim()) {
      setQuickError("Meeting title cannot be empty.")
      return
    }
    setCreating(true)
    setQuickError(null)
    try {
      const payload: Record<string, unknown> = {
        title: quickTitle.trim(),
        timezone_name: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        participant_ids: [],
      }
      if (quickStart) {
        payload.scheduled_start = new Date(quickStart).toISOString()
      }
      const created = await apiClient.post<MeetingItem>("/api/meetings", payload)
      setMeetings((prev) => [created.data, ...prev])
      setQuickTitle("")
      setQuickStart("")
      setQuickOpen(false)
    } catch (err) {
      setQuickError(extractApiError(err, "Failed to create meeting"))
    } finally {
      setCreating(false)
    }
  }

  if (loading) {
    return <LoadingState label="Loading workspace overview..." />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title={`Welcome back${user?.full_name ? `, ${user.full_name}` : ""}`}
        description="Coordinate upcoming meetings, team conversations, and workspace alerts."
        badge={user?.role ? <StatusBadge status={user.role} /> : undefined}
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("/chat")}>
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Open Team Chat
            </Button>
            <Button onClick={() => setQuickOpen((prev) => !prev)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {quickOpen ? "Close Quick Meeting" : "Quick Meeting"}
            </Button>
          </>
        }
      />

      {error && <ErrorState message={error} onRetry={() => void loadDashboard()} />}

      {quickOpen && (
        <form
          onSubmit={handleQuickCreate}
          className="rounded-xl border border-blue-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Create Quick Meeting</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/meetings")}
            >
              Full scheduler
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
          {quickError && <Alert variant="destructive">{quickError}</Alert>}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <FormField id="dash-quick-title" label="Meeting Title" required className="md:col-span-2">
              <Input
                id="dash-quick-title"
                placeholder="e.g. Daily Product Standup"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                required
              />
            </FormField>
            <FormField id="dash-quick-start" label="Start Time (optional)">
              <Input
                id="dash-quick-start"
                type="datetime-local"
                value={quickStart}
                onChange={(e) => setQuickStart(e.target.value)}
              />
            </FormField>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setQuickOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={creating}>
              {creating ? "Creating..." : "Create & List"}
            </Button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Upcoming / Active Meetings"
          value={meetings.length}
          helper={meetings[0] ? `Next: ${meetings[0].title}` : "No scheduled sessions"}
          icon={Video}
          tone="blue"
          onClick={() => navigate("/meetings")}
        />
        <StatCard
          label="Conversations"
          value={conversations.length}
          helper="Direct & group channels"
          icon={MessageSquare}
          tone="slate"
          onClick={() => navigate("/chat")}
        />
        <StatCard
          label="Pending Invitations"
          value={invitations.length}
          helper={invitations.length > 0 ? "Awaiting your response" : "All caught up"}
          icon={Mail}
          tone={invitations.length > 0 ? "amber" : "slate"}
          onClick={() => navigate("/invitations")}
        />
        <StatCard
          label="Unread Notifications"
          value={unreadNotifications}
          helper="Real-time alerts"
          icon={Bell}
          tone={unreadNotifications > 0 ? "emerald" : "slate"}
          onClick={() => navigate("/notifications")}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                Upcoming & Active Meetings
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate("/meetings")}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View all
            </button>
          </div>
          {meetings.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Video}
                title="No upcoming meetings"
                description="Start an instant room or schedule a session for your team."
                action={
                  <Button size="sm" onClick={() => navigate("/meetings")}>
                    Schedule Meeting
                  </Button>
                }
                className="border-0 shadow-none py-6"
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {meetings.slice(0, 5).map((m) => (
                <li
                  key={m.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-slate-900 truncate">{m.title}</p>
                      <StatusBadge status={m.status} showDot className="capitalize" />
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {m.scheduled_start
                        ? `${new Date(m.scheduled_start).toLocaleString()} (${m.timezone_name})`
                        : "Instant meeting"}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => navigate(`/meetings/${m.id}/lobby`)}>
                    Join
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-xs flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">Recent Notifications</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate("/notifications")}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View all
            </button>
          </div>
          {notifications.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 my-auto">
              No notifications yet.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.slice(0, 5).map((n) => (
                <li key={n.id} className="px-5 py-3 space-y-0.5">
                  <div className="flex items-center gap-2">
                    {!n.is_read && (
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
                    )}
                    <p className="text-xs font-semibold text-slate-900 truncate">{n.title}</p>
                  </div>
                  {n.content && (
                    <p className="text-xs text-slate-500 line-clamp-2">{n.content}</p>
                  )}
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">Recent Team Activity & Chat</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate("/chat")}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            Open chat
          </button>
        </div>
        {conversations.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No conversations started yet. Start a direct or group message from Team Chat.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {conversations.slice(0, 5).map((c) => {
              const label =
                c.name ||
                c.participants
                  .filter((p) => p.id !== user?.id)
                  .map((p) => p.full_name)
                  .join(", ") ||
                "Direct Message"
              return (
                <li
                  key={c.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar name={label} isGroup={c.is_group} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{label}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {c.is_group ? `Group · ${c.participants.length} members` : "Direct message"} ·{" "}
                        {new Date(c.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {c.unread_count > 0 && (
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-600 text-white tabular-nums">
                        {c.unread_count}
                      </span>
                    )}
                    <Button size="sm" variant="outline" onClick={() => navigate(`/chat?conv=${c.id}`)}>
                      Open
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

export default DashboardPage
