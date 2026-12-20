/** Meeting invitations page (Phase 5). */

import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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
    fetchInvitations()
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-2 text-sm text-gray-600">Loading invitations...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Meeting Invitations</h1>
        <p className="text-sm text-gray-600 mt-0.5">Accept or decline invitations to join meetings</p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      {invitations.length === 0 ? (
        <div className="bg-white p-8 rounded-lg border border-gray-200 text-center">
          <p className="text-gray-500 text-sm">No invitations found.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">Meeting</th>
                <th className="px-4 py-3 font-medium text-gray-600">Invited By</th>
                <th className="px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="px-4 py-3 font-medium text-gray-600 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invitations.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">
                      {inv.meeting?.title || `Meeting #${inv.meeting_id}`}
                    </div>
                    <div className="text-xs text-gray-500 font-mono">
                      {inv.meeting?.room_name || ""}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">
                      {inv.inviter?.full_name || `User #${inv.inviter_id}`}
                    </div>
                    <div className="text-xs text-gray-500">{inv.inviter?.email || ""}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                        inv.status === "pending"
                          ? "bg-yellow-100 text-yellow-800"
                          : inv.status === "accepted"
                          ? "bg-green-100 text-green-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {inv.status === "pending" ? (
                      <div className="flex gap-2 justify-end">
                        <Button
                          size="sm"
                          onClick={() => respondToInvitation(inv.id, "accept")}
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => respondToInvitation(inv.id, "decline")}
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
                        Join
                      </Button>
                    ) : (
                      <span className="text-xs text-gray-400 capitalize">{inv.status}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default InvitationsPage
