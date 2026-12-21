import React, { useEffect, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate } from "react-router-dom"
import {
  Calendar,
  Clock,
  Edit3,
  Globe,
  Plus,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react"

import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  SearchInput,
  StatusBadge,
  UserAvatar,
} from "@/components/ui"
import {
  apiClient,
  extractApiError,
  InvitationItem,
  MeetingItem,
  MeetingParticipantItem,
  UserDirectoryEntry,
} from "@/lib/api"
import { RootState } from "@/redux/store"

function toLocalDateTimeInputValue(iso: string | null): string {
  if (!iso) return ""
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ""
  const offsetMs = dt.getTimezoneOffset() * 60000
  return new Date(dt.getTime() - offsetMs).toISOString().slice(0, 16)
}

function isValidIanaTimezone(tz: string): boolean {
  const trimmed = tz.trim()
  if (!trimmed) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed })
    return true
  } catch {
    return false
  }
}

function MeetingsPage() {
  const navigate = useNavigate()
  const { user } = useSelector((state: RootState) => state.auth)

  const [meetings, setMeetings] = useState<MeetingItem[]>([])
  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")

  // Create / Schedule form state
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

  // Invite to existing meeting state
  const [inviteMeetingId, setInviteMeetingId] = useState<number | null>(null)
  const [inviteeId, setInviteeId] = useState<string>("")
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<{
    kind: "cancel" | "end"
    meetingId: number
  } | null>(null)

  // Edit meeting modal state
  const [editingMeeting, setEditingMeeting] = useState<MeetingItem | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [editDescription, setEditDescription] = useState("")
  const [editScheduledStart, setEditScheduledStart] = useState("")
  const [editScheduledEnd, setEditScheduledEnd] = useState("")
  const [editTimezone, setEditTimezone] = useState("UTC")
  const [editSubmitting, setEditSubmitting] = useState(false)

  // Participant roster & invitation status modal state
  const [rosterMeeting, setRosterMeeting] = useState<MeetingItem | null>(null)
  const [rosterParticipants, setRosterParticipants] = useState<MeetingParticipantItem[]>([])
  const [rosterInvitations, setRosterInvitations] = useState<InvitationItem[]>([])
  const [rosterLoading, setRosterLoading] = useState(false)
  const [rosterAddUserId, setRosterAddUserId] = useState("")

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
    void loadData()
  }, [user?.id])

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      setError("Meeting title cannot be empty.")
      return
    }
    const normalizedTz = timezoneName.trim() || "UTC"
    if (!isValidIanaTimezone(normalizedTz)) {
      setError("Invalid IANA timezone identifier (e.g. UTC or America/New_York).")
      return
    }
    if (scheduledStart && scheduledEnd && new Date(scheduledEnd) <= new Date(scheduledStart)) {
      setError("Scheduled end time must be after start time.")
      return
    }
    setSubmitting(true)
    setError(null)

    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        timezone_name: normalizedTz,
        participant_ids: [],
      }
      if (scheduledStart) {
        payload.scheduled_start = new Date(scheduledStart).toISOString()
      }
      if (scheduledEnd) {
        payload.scheduled_end = new Date(scheduledEnd).toISOString()
      }

      const created = await apiClient.post<MeetingItem>("/api/meetings", payload)

      const failedInvites: string[] = []
      for (const uid of selectedInvitees) {
        try {
          await apiClient.post("/api/invitations", {
            meeting_id: created.data.id,
            invitee_id: uid,
          })
        } catch (inviteErr) {
          const colleague = directory.find((d) => d.id === uid)
          const label = colleague ? colleague.full_name : `User #${uid}`
          failedInvites.push(`${label} (${extractApiError(inviteErr, "failed")})`)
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
      if (failedInvites.length > 0) {
        setError(`Some invitations could not be sent: ${failedInvites.join("; ")}`)
      }
    } catch (err) {
      setError(extractApiError(err, "Failed to create meeting"))
    } finally {
      setSubmitting(false)
    }
  }

  const openEditModal = (m: MeetingItem) => {
    setError(null)
    setEditingMeeting(m)
    setEditTitle(m.title)
    setEditDescription(m.description || "")
    setEditScheduledStart(toLocalDateTimeInputValue(m.scheduled_start))
    setEditScheduledEnd(toLocalDateTimeInputValue(m.scheduled_end))
    setEditTimezone(m.timezone_name || "UTC")
  }

  const handleEditMeeting = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingMeeting) return
    if (!editTitle.trim()) {
      setError("Meeting title cannot be empty.")
      return
    }
    const normalizedEditTz = editTimezone.trim() || "UTC"
    if (!isValidIanaTimezone(normalizedEditTz)) {
      setError("Invalid IANA timezone identifier (e.g. UTC or America/New_York).")
      return
    }
    if (
      editScheduledStart &&
      editScheduledEnd &&
      new Date(editScheduledEnd) <= new Date(editScheduledStart)
    ) {
      setError("Scheduled end time must be after start time.")
      return
    }

    setEditSubmitting(true)
    setError(null)
    try {
      const payload: Record<string, unknown> = {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        timezone_name: normalizedEditTz,
        scheduled_start: editScheduledStart ? new Date(editScheduledStart).toISOString() : null,
        scheduled_end: editScheduledEnd ? new Date(editScheduledEnd).toISOString() : null,
      }
      const res = await apiClient.put<MeetingItem>(`/api/meetings/${editingMeeting.id}`, payload)
      setMeetings((prev) => prev.map((m) => (m.id === editingMeeting.id ? res.data : m)))
      setEditingMeeting(null)
      setActionMessage(`Meeting "${res.data.title}" updated.`)
    } catch (err) {
      setError(extractApiError(err, "Failed to update meeting"))
    } finally {
      setEditSubmitting(false)
    }
  }

  const loadRoster = async (m: MeetingItem) => {
    setRosterMeeting(m)
    setRosterLoading(true)
    setRosterAddUserId("")
    setError(null)
    try {
      const isHost = m.created_by === user?.id
      const [pRes, iRes] = await Promise.all([
        apiClient.get<MeetingParticipantItem[]>(`/api/meetings/${m.id}/participants`),
        isHost
          ? apiClient.get<InvitationItem[]>(`/api/invitations/meeting/${m.id}`)
          : Promise.resolve({ data: [] as InvitationItem[] }),
      ])
      setRosterParticipants(pRes.data)
      setRosterInvitations(iRes.data)
    } catch (err) {
      setError(extractApiError(err, "Failed to load meeting participants"))
      setRosterMeeting(null)
    } finally {
      setRosterLoading(false)
    }
  }

  const handleRosterAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!rosterMeeting || !rosterAddUserId) return
    try {
      await apiClient.post(`/api/meetings/${rosterMeeting.id}/participants`, {
        user_id: Number(rosterAddUserId),
      })
      setRosterAddUserId("")
      setActionMessage("Participant added to meeting.")
      await loadRoster(rosterMeeting)
    } catch (err) {
      setError(extractApiError(err, "Failed to add participant"))
    }
  }

  const handleRosterRemoveParticipant = async (userId: number) => {
    if (!rosterMeeting) return
    try {
      await apiClient.delete(`/api/meetings/${rosterMeeting.id}/participants/${userId}`)
      setActionMessage("Participant removed from meeting.")
      await loadRoster(rosterMeeting)
    } catch (err) {
      setError(extractApiError(err, "Failed to remove participant"))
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

  const searched = meetings.filter((m) => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      m.title.toLowerCase().includes(q) ||
      (m.description || "").toLowerCase().includes(q) ||
      m.room_name.toLowerCase().includes(q)
    )
  })

  const filtered =
    statusFilter === "all"
      ? searched
      : searched.filter((m) => m.status === statusFilter)

  const upcomingMeetings = filtered.filter((m) => m.status === "active" || m.status === "scheduled")
  const pastMeetings = filtered.filter((m) => m.status === "ended" || m.status === "cancelled")

  const renderMeetingCard = (m: MeetingItem) => {
    const isCreator = m.created_by === user?.id
    const canJoin = m.status === "scheduled" || m.status === "active"
    return (
      <div
        key={m.id}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs transition-colors hover:border-slate-300 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900 truncate">{m.title}</h3>
            <StatusBadge status={m.status} showDot className="capitalize" />
            {isCreator && <StatusBadge status="Host" tone="info" />}
          </div>
          {m.description && (
            <p className="text-sm text-slate-600 line-clamp-2">{m.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {m.scheduled_start
                ? `${new Date(m.scheduled_start).toLocaleString()}${
                    m.scheduled_end ? ` – ${new Date(m.scheduled_end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""
                  }`
                : "Instant meeting"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {m.timezone_name}
            </span>
            <span className="font-mono text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
              {m.room_name}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canJoin && (
            <Button size="sm" onClick={() => navigate(`/meetings/${m.id}/lobby`)}>
              <Video className="h-3.5 w-3.5" aria-hidden="true" />
              Join Meeting
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => void loadRoster(m)}>
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Participants
          </Button>
          {isCreator && canJoin && (
            <Button size="sm" variant="outline" onClick={() => openEditModal(m)}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          )}
          {canJoin && (
            <Button size="sm" variant="outline" onClick={() => setInviteMeetingId(m.id)}>
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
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
              className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              onClick={() => setConfirmAction({ kind: "cancel", meetingId: m.id })}
            >
              Cancel
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (loading) {
    return <LoadingState label="Loading meetings..." />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Meetings"
        description="Create instant rooms, schedule timezone-aware sessions, and manage participants."
        actions={
          <Button onClick={() => setShowCreate((prev) => !prev)}>
            {showCreate ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                + New Meeting
              </>
            )}
          </Button>
        }
      />

      {error && <Alert variant="destructive">{error}</Alert>}
      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}

      {showCreate && (
        <form
          onSubmit={handleCreateMeeting}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">Create or Schedule Meeting</h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField id="meeting-title" label="Meeting Title" required>
              <Input
                id="meeting-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Engineering All-Hands"
                required
              />
            </FormField>
            <FormField id="meeting-tz" label="Timezone">
              <Input
                id="meeting-tz"
                value={timezoneName}
                onChange={(e) => setTimezoneName(e.target.value)}
                placeholder="UTC or America/New_York"
              />
            </FormField>
            <FormField id="meeting-start" label="Scheduled Start (optional)">
              <Input
                id="meeting-start"
                type="datetime-local"
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </FormField>
            <FormField id="meeting-end" label="Scheduled End (optional)">
              <Input
                id="meeting-end"
                type="datetime-local"
                value={scheduledEnd}
                onChange={(e) => setScheduledEnd(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="meeting-desc" label="Description (optional)">
            <Input
              id="meeting-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agenda or meeting notes"
            />
          </FormField>

          {directory.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700">Invite Colleagues</p>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-3 border border-slate-200 rounded-lg bg-slate-50/50">
                {directory.map((colleague) => {
                  const selected = selectedInvitees.includes(colleague.id)
                  return (
                    <button
                      key={colleague.id}
                      type="button"
                      onClick={() => toggleInvitee(colleague.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        selected
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {colleague.full_name} ({colleague.email})
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Meeting"}
            </Button>
          </div>
        </form>
      )}

      {editingMeeting && (
        <form
          onSubmit={handleEditMeeting}
          className="rounded-xl border border-blue-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Edit Meeting #{editingMeeting.id}
            </h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => setEditingMeeting(null)}>
              Close
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField id="edit-meeting-title" label="Meeting Title" required>
              <Input
                id="edit-meeting-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
              />
            </FormField>
            <FormField id="edit-meeting-tz" label="Timezone (IANA)" required>
              <Input
                id="edit-meeting-tz"
                value={editTimezone}
                onChange={(e) => setEditTimezone(e.target.value)}
                placeholder="e.g. UTC or America/New_York"
                required
              />
            </FormField>
            <FormField id="edit-meeting-start" label="Scheduled Start">
              <Input
                id="edit-meeting-start"
                type="datetime-local"
                value={editScheduledStart}
                onChange={(e) => setEditScheduledStart(e.target.value)}
              />
            </FormField>
            <FormField id="edit-meeting-end" label="Scheduled End">
              <Input
                id="edit-meeting-end"
                type="datetime-local"
                value={editScheduledEnd}
                onChange={(e) => setEditScheduledEnd(e.target.value)}
              />
            </FormField>
          </div>
          <FormField id="edit-meeting-desc" label="Description">
            <Input
              id="edit-meeting-desc"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditingMeeting(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={editSubmitting}>
              {editSubmitting ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      )}

      {rosterMeeting && (
        <section
          aria-label="Meeting Participants"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Participants — {rosterMeeting.title}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {rosterParticipants.length} participant{rosterParticipants.length === 1 ? "" : "s"}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setRosterMeeting(null)}>
              Close
            </Button>
          </div>

          {rosterLoading ? (
            <LoadingState compact label="Loading participants..." />
          ) : (
            <div className="space-y-4">
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {rosterParticipants.map((p) => {
                  const isMeetingCreator = rosterMeeting.created_by === user?.id
                  const canRemove =
                    isMeetingCreator &&
                    p.user_id !== rosterMeeting.created_by &&
                    rosterMeeting.status !== "ended" &&
                    rosterMeeting.status !== "cancelled"
                  return (
                    <li key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar name={p.full_name || `User #${p.user_id}`} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {p.full_name || `User #${p.user_id}`}
                            </p>
                            {p.is_host && <StatusBadge status="Host" tone="info" />}
                          </div>
                          {p.email && <p className="text-xs text-slate-500 truncate">{p.email}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs text-slate-500">
                          {p.joined_at && !p.left_at
                            ? "In room"
                            : p.left_at
                            ? "Left"
                            : "Added"}
                        </span>
                        {canRemove && (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => void handleRosterRemoveParticipant(p.user_id)}
                          >
                            Remove
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>

              {rosterMeeting.created_by === user?.id &&
                (rosterMeeting.status === "scheduled" || rosterMeeting.status === "active") && (
                  <form
                    onSubmit={handleRosterAddParticipant}
                    className="flex flex-col sm:flex-row items-end gap-3"
                  >
                    <div className="flex-1 w-full space-y-1.5">
                      <label
                        htmlFor="roster-add-select"
                        className="text-xs font-medium text-slate-700"
                      >
                        Add Participant Directly
                      </label>
                      <select
                        id="roster-add-select"
                        value={rosterAddUserId}
                        onChange={(e) => setRosterAddUserId(e.target.value)}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
                        required
                      >
                        <option value="">Select colleague...</option>
                        {directory
                          .filter((u) => !rosterParticipants.some((p) => p.user_id === u.id))
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.full_name} ({u.email})
                            </option>
                          ))}
                      </select>
                    </div>
                    <Button type="submit">Add Participant</Button>
                  </form>
                )}

              {rosterInvitations.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Invitations
                  </h3>
                  <ul className="space-y-2 text-xs">
                    {rosterInvitations.map((inv) => (
                      <li
                        key={inv.id}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-slate-700"
                      >
                        <span>
                          {inv.invitee?.full_name || `User #${inv.invitee_id}`}
                        </span>
                        <StatusBadge status={inv.status} className="capitalize" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {inviteMeetingId !== null && (
        <form
          onSubmit={handleSendInvite}
          className="rounded-xl border border-blue-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full space-y-1.5">
            <label htmlFor="invite-user-select" className="text-xs font-medium text-slate-700">
              Invite Employee to Meeting #{inviteMeetingId}
            </label>
            <select
              id="invite-user-select"
              value={inviteeId}
              onChange={(e) => setInviteeId(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {["all", "active", "scheduled", "ended", "cancelled"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition-colors ${
                statusFilter === st
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search meetings or room ID..."
          containerClassName="w-full sm:w-72"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No meetings found"
          description="Create one to start a video conference or clear active filters."
        />
      ) : statusFilter === "all" ? (
        <div className="space-y-6">
          {upcomingMeetings.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Upcoming & Active ({upcomingMeetings.length})
              </h2>
              <div className="grid grid-cols-1 gap-3">
                {upcomingMeetings.map(renderMeetingCard)}
              </div>
            </section>
          )}
          {pastMeetings.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Past & Cancelled ({pastMeetings.length})
              </h2>
              <div className="grid grid-cols-1 gap-3">
                {pastMeetings.map(renderMeetingCard)}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">{filtered.map(renderMeetingCard)}</div>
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
            void executeEndMeeting(target.meetingId)
          } else {
            void executeCancelMeeting(target.meetingId)
          }
        }}
      />
    </div>
  )
}

export default MeetingsPage
