/** Meetings management page - create, schedule, invite, edit, cancel, and join meetings. */

import React, { useEffect, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate } from "react-router-dom"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  apiClient,
  extractApiError,
  MeetingItem,
  UserDirectoryEntry,
} from "@/lib/api"
import { RootState } from "@/redux/store"

function MeetingsPage() {
  const navigate = useNavigate()
  const { user } = useSelector((state: RootState) => state.auth)

  const [meetings, setMeetings] = useState<MeetingItem[]>([])
  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>("all")

  // Create / Schedule modal state
  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [scheduledStart, setScheduledStart] = useState("")
  const [scheduledEnd, setScheduledEnd] = useState("")
  const [timezoneName, setTimezoneName] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  )
  const [selectedInvitees, setSelectedInvitees] = useState<number[]>([])
  const [submitting, setSubmitting] = useState(false)

  // Invite to existing meeting modal state
  const [inviteMeetingId, setInviteMeetingId] = useState<number | null>(null)
  const [inviteeId, setInviteeId] = useState<string>("")
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<{
    kind: "cancel" | "end"
    meetingId: number
  } | null>(null)

  const loadData = async () => {
    try {
      const [mRes, dRes] = await Promise.all([
        apiClient.get<MeetingItem[]>("/api/meetings"),
        apiClient.get<UserDirectoryEntry[]>("/api/users/directory?limit=200"),
      ])
      setMeetings(mRes.data)
      setDirectory(dRes.data.filter((u) => u.id !== user?.id))
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load meetings"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [user?.id])

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSubmitting(true)
    setError(null)

    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        timezone_name: timezoneName,
        participant_ids: [],
      }
      if (scheduledStart) {
        payload.scheduled_start = new Date(scheduledStart).toISOString()
      }
      if (scheduledEnd) {
        payload.scheduled_end = new Date(scheduledEnd).toISOString()
      }

      const created = await apiClient.post<MeetingItem>("/api/meetings", payload)

      for (const uid of selectedInvitees) {
        try {
          await apiClient.post("/api/invitations", {
            meeting_id: created.data.id,
            invitee_id: uid,
          })
        } catch {
          // Continue sending remaining invitations
        }
      }

      setMeetings((prev) => [created.data, ...prev])
      setTitle("")
      setDescription("")
      setScheduledStart("")
      setScheduledEnd("")
      setSelectedInvitees([])
      setShowCreate(false)
      setActionMessage(`Meeting "${created.data.title}" created.`)
    } catch (err) {
      setError(extractApiError(err, "Failed to create meeting"))
    } finally {
      setSubmitting(false)
    }
  }

  const executeCancelMeeting = async (meetingId: number) => {
    try {
      const res = await apiClient.post<MeetingItem>(`/api/meetings/${meetingId}/cancel`)
      setMeetings((prev) => prev.map((m) => (m.id === meetingId ? res.data : m)))
      setActionMessage("Meeting cancelled.")
    } catch (err) {
      setError(extractApiError(err, "Failed to cancel meeting"))
    }
  }

  const executeEndMeeting = async (meetingId: number) => {
    try {
      const res = await apiClient.post<MeetingItem>(`/api/meetings/${meetingId}/end`)
      setMeetings((prev) => prev.map((m) => (m.id === meetingId ? res.data : m)))
      setActionMessage("Meeting ended.")
    } catch (err) {
      setError(extractApiError(err, "Failed to end meeting"))
    }
  }

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteMeetingId || !inviteeId) return
    try {
      await apiClient.post("/api/invitations", {
        meeting_id: inviteMeetingId,
        invitee_id: Number(inviteeId),
      })
      setInviteMeetingId(null)
      setInviteeId("")
      setActionMessage("Invitation sent.")
    } catch (err) {
      setError(extractApiError(err, "Failed to send invitation"))
    }
  }

  const toggleInvitee = (uid: number) => {
    setSelectedInvitees((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    )
  }

  const filtered =
    statusFilter === "all"
      ? meetings
      : meetings.filter((m) => m.status === statusFilter)

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-2 text-sm text-gray-600">Loading meetings...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Meetings</h1>
          <p className="text-sm text-gray-600">Create instant meetings, schedule sessions, and join rooms</p>
        </div>
        <Button onClick={() => setShowCreate((prev) => !prev)}>
          {showCreate ? "Close Form" : "+ New Meeting"}
        </Button>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}

      {showCreate && (
        <form
          onSubmit={handleCreateMeeting}
          className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-4"
        >
          <h2 className="text-lg font-semibold text-gray-900">Create or Schedule Meeting</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="meeting-title">Meeting Title</Label>
              <Input
                id="meeting-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Engineering All-Hands"
                required
              />
            </div>
            <div>
              <Label htmlFor="meeting-tz">Timezone</Label>
              <Input
                id="meeting-tz"
                value={timezoneName}
                onChange={(e) => setTimezoneName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="meeting-start">Scheduled Start (optional)</Label>
              <Input
                id="meeting-start"
                type="datetime-local"
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="meeting-end">Scheduled End (optional)</Label>
              <Input
                id="meeting-end"
                type="datetime-local"
                value={scheduledEnd}
                onChange={(e) => setScheduledEnd(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="meeting-desc">Description (optional)</Label>
            <Input
              id="meeting-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda or meeting notes"
            />
          </div>

          {directory.length > 0 && (
            <div>
              <Label>Invite Colleagues</Label>
              <div className="mt-1.5 flex flex-wrap gap-2 max-h-36 overflow-y-auto p-2 border border-gray-200 rounded-md">
                {directory.map((colleague) => {
                  const selected = selectedInvitees.includes(colleague.id)
                  return (
                    <button
                      key={colleague.id}
                      type="button"
                      onClick={() => toggleInvitee(colleague.id)}
                      className={`px-3 py-1 rounded-full text-xs border transition-colors ${
                        selected
                          ? "bg-primary text-white border-primary"
                          : "bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100"
                      }`}
                    >
                      {colleague.full_name} ({colleague.email})
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Meeting"}
            </Button>
          </div>
        </form>
      )}

      {inviteMeetingId !== null && (
        <form
          onSubmit={handleSendInvite}
          className="bg-white p-4 rounded-lg border border-blue-200 shadow-sm flex flex-col sm:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <Label htmlFor="invite-user-select">Invite Employee to Meeting #{inviteMeetingId}</Label>
            <select
              id="invite-user-select"
              value={inviteeId}
              onChange={(e) => setInviteeId(e.target.value)}
              className="mt-1 w-full h-10 rounded-md border border-input bg-white px-3 text-sm"
              required
            >
              <option value="">Select colleague...</option>
              {directory.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name} ({u.email})
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit">Send Invite</Button>
            <Button type="button" variant="outline" onClick={() => setInviteMeetingId(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {["all", "active", "scheduled", "ended", "cancelled"].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize border ${
              statusFilter === st
                ? "bg-primary text-white border-primary"
                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white p-8 rounded-lg border border-gray-200 text-center text-gray-500">
          No meetings found. Create one to start a video conference.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((m) => {
            const isCreator = m.created_by === user?.id
            const canJoin = m.status === "scheduled" || m.status === "active"
            return (
              <div
                key={m.id}
                className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-gray-900">{m.title}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                        m.status === "active"
                          ? "bg-green-100 text-green-700"
                          : m.status === "scheduled"
                          ? "bg-blue-100 text-blue-700"
                          : m.status === "cancelled"
                          ? "bg-red-100 text-red-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  {m.description && <p className="text-sm text-gray-600">{m.description}</p>}
                  <p className="text-xs text-gray-500">
                    Room: <code className="font-mono">{m.room_name}</code> ·{" "}
                    {m.scheduled_start
                      ? `${new Date(m.scheduled_start).toLocaleString()} (${m.timezone_name})`
                      : "Instant meeting"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canJoin && (
                    <Button size="sm" onClick={() => navigate(`/meetings/${m.id}/lobby`)}>
                      Join Meeting
                    </Button>
                  )}
                  {canJoin && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setInviteMeetingId(m.id)}
                    >
                      Invite
                    </Button>
                  )}
                  {isCreator && m.status === "active" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setConfirmAction({ kind: "end", meetingId: m.id })}
                    >
                      End
                    </Button>
                  )}
                  {isCreator && m.status === "scheduled" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirmAction({ kind: "cancel", meetingId: m.id })}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction?.kind === "end" ? "End Meeting" : "Cancel Meeting"}
        description={
          confirmAction?.kind === "end"
            ? "End this meeting for all connected participants?"
            : "Cancel this scheduled meeting? Participants will be notified."
        }
        confirmLabel={confirmAction?.kind === "end" ? "End Meeting" : "Cancel Meeting"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return
          const target = confirmAction
          setConfirmAction(null)
          if (target.kind === "end") {
            executeEndMeeting(target.meetingId)
          } else {
            executeCancelMeeting(target.meetingId)
          }
        }}
      />
    </div>
  )
}

export default MeetingsPage
