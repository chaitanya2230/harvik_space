/** Dashboard page for harvik_space. */

import React, { useEffect, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate } from "react-router-dom"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  apiClient,
  ConversationItem,
  extractApiError,
  InvitationItem,
  MeetingItem,
} from "@/lib/api"
import { RootState } from "@/redux/store"

function DashboardPage() {
  const navigate = useNavigate()
  const { user } = useSelector((state: RootState) => state.auth)
  const [meetings, setMeetings] = useState<MeetingItem[]>([])
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [invitations, setInvitations] = useState<InvitationItem[]>([])
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      apiClient.get<MeetingItem[]>("/api/meetings"),
      apiClient.get<ConversationItem[]>("/api/conversations"),
      apiClient.get<InvitationItem[]>("/api/invitations?include_responded=false"),
      apiClient.get<{ unread_count: number }>("/api/notifications/unread-count"),
    ])
      .then(([mRes, cRes, iRes, nRes]) => {
        if (!active) return
        setMeetings(mRes.data.filter((m) => m.status === "scheduled" || m.status === "active"))
        setConversations(cRes.data)
        setInvitations(iRes.data)
        setUnreadNotifications(nRes.data.unread_count)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(extractApiError(err, "Failed to load dashboard summary"))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-2 text-sm text-gray-600">Loading workspace...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Welcome back{user?.full_name ? `, ${user.full_name}` : ""}
          </h1>
          <p className="text-sm text-gray-600 mt-0.5">
            {user?.role ? `${user.role} workspace` : "Harvik Technologies workspace"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate("/meetings")}>New / Join Meeting</Button>
          <Button variant="outline" onClick={() => navigate("/chat")}>
            Open Team Chat
          </Button>
        </div>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Upcoming / Active Meetings</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{meetings.length}</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Conversations</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{conversations.length}</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Pending Invitations</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{invitations.length}</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Unread Notifications</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{unreadNotifications}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-lg border border-gray-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Upcoming & Active Meetings</h2>
            <button
              type="button"
              onClick={() => navigate("/meetings")}
              className="text-xs font-medium text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {meetings.length === 0 ? (
            <p className="text-sm text-gray-500 py-4">No upcoming meetings scheduled.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {meetings.slice(0, 5).map((m) => (
                <li key={m.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{m.title}</p>
                    <p className="text-xs text-gray-500">
                      {m.scheduled_start
                        ? new Date(m.scheduled_start).toLocaleString()
                        : "Instant meeting"}{" "}
                      · <span className="capitalize">{m.status}</span>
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

        <section className="bg-white rounded-lg border border-gray-200 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Recent Conversations</h2>
            <button
              type="button"
              onClick={() => navigate("/chat")}
              className="text-xs font-medium text-primary hover:underline"
            >
              Open chat
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="text-sm text-gray-500 py-4">No recent conversations yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {conversations.slice(0, 5).map((c) => {
                const label =
                  c.name ||
                  c.participants
                    .filter((p) => p.id !== user?.id)
                    .map((p) => p.full_name)
                    .join(", ") ||
                  "Direct Message"
                return (
                  <li key={c.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{label}</p>
                      <p className="text-xs text-gray-500">
                        {c.is_group ? "Group chat" : "Direct message"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.unread_count > 0 && (
                        <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-primary text-white">
                          {c.unread_count}
                        </span>
                      )}
                      <Button size="sm" variant="outline" onClick={() => navigate("/chat")}>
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

      <section className="bg-white rounded-lg border border-gray-200 shadow-sm p-5">
        <h2 className="text-base font-semibold text-gray-900 mb-3">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Button variant="outline" onClick={() => navigate("/meetings")}>
            Schedule Meeting
          </Button>
          <Button variant="outline" onClick={() => navigate("/chat")}>
            Start Chat
          </Button>
          <Button variant="outline" onClick={() => navigate("/invitations")}>
            Invitations ({invitations.length})
          </Button>
          <Button variant="outline" onClick={() => navigate("/settings")}>
            Account Settings
          </Button>
        </div>
      </section>
    </div>
  )
}

export default DashboardPage
