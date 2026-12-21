import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Mail, Video } from "lucide-react"

import {
  Alert,
  Button,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadingState,
  PageHeader,
  StatusBadge,
  UserAvatar,
} from "@/components/ui"
import { apiClient, extractApiError, InvitationItem } from "@/lib/api"

function InvitationsPage() {
  const navigate = useNavigate()
  const [invitations, setInvitations] = useState<InvitationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchInvitations = async () => {
    try {
      const response = await apiClient.get<InvitationItem[]>("/api/invitations")
      setInvitations(response.data)
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load invitations"))
    } finally {
      setLoading(false)
    }
  }

  const respondToInvitation = async (
    invitationId: number,
    action: "accept" | "decline"
  ) => {
    try {
      const response = await apiClient.post<InvitationItem>(
        `/api/invitations/${invitationId}/respond`,
        { action }
      )
      setInvitations((prev) =>
        prev.map((inv) => (inv.id === invitationId ? response.data : inv))
      )
    } catch (err) {
      setError(extractApiError(err, "Failed to respond to invitation"))
    }
  }

  useEffect(() => {
    void fetchInvitations()
  }, [])

  const columns: DataTableColumn<InvitationItem>[] = [
    {
      key: "meeting",
      header: "Meeting",
      render: (inv) => (
        <div className="space-y-0.5 min-w-0">
          <p className="font-medium text-slate-900 truncate">
            {inv.meeting?.title || `Meeting #${inv.meeting_id}`}
          </p>
          <p className="text-xs text-slate-500 font-mono">
            {inv.meeting?.room_name || ""}
            {inv.meeting?.scheduled_start
              ? ` · ${new Date(inv.meeting.scheduled_start).toLocaleString()}`
              : ""}
          </p>
        </div>
      ),
    },
    {
      key: "inviter",
      header: "Invited By",
      render: (inv) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar
            name={inv.inviter?.full_name || `User #${inv.inviter_id}`}
            size="sm"
          />
          <div className="min-w-0">
            <p className="font-medium text-slate-900 truncate">
              {inv.inviter?.full_name || `User #${inv.inviter_id}`}
            </p>
            <p className="text-xs text-slate-500 truncate">{inv.inviter?.email || ""}</p>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (inv) => (
        <StatusBadge status={inv.status} showDot className="capitalize" />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (inv) =>
        inv.status === "pending" ? (
          <div className="flex gap-2 justify-end">
            <Button size="sm" onClick={() => void respondToInvitation(inv.id, "accept")}>
              Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void respondToInvitation(inv.id, "decline")}
            >
              Decline
            </Button>
          </div>
        ) : inv.status === "accepted" &&
          inv.meeting &&
          inv.meeting.status !== "cancelled" &&
          inv.meeting.status !== "ended" ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/meetings/${inv.meeting_id}/lobby`)}
          >
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
            Join
          </Button>
        ) : (
          <span className="text-xs text-slate-400 capitalize">{inv.status}</span>
        ),
    },
  ]

  if (loading) {
    return <LoadingState label="Loading invitations..." />
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <PageHeader
        title="Meeting Invitations"
        description="Accept or decline invitations to join meetings."
      />

      {error && <Alert variant="destructive">{error}</Alert>}

      <DataTable
        data={invitations}
        columns={columns}
        getRowKey={(inv) => inv.id}
        emptyState={
          <EmptyState
            icon={Mail}
            title="No invitations found"
            description="When colleagues invite you to meetings, invitations appear here."
          />
        }
      />
    </div>
  )
}

export default InvitationsPage
