/** Admin Dashboard page (Phase 6). */

import React, { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { apiClient, extractApiError } from "@/lib/api"

interface AdminStats {
  total_users: number
  active_users: number
  total_meetings: number
  active_meetings: number
  total_conversations: number
  total_messages: number
  total_files: number
  database_status: string
  redis_status: string
  livekit_status?: string
}

interface AuditEntry {
  id: number
  actor_id: number | null
  action: string
  target_type: string | null
  target_id: number | null
  details: string | null
  ip_address: string | null
  created_at: string
}

function AdminDashboardPage() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      apiClient.get<AdminStats>("/api/admin/stats"),
      apiClient.get<AuditEntry[]>("/api/audit?limit=25"),
    ])
      .then(([statsRes, auditRes]) => {
        if (!active) return
        setStats(statsRes.data)
        setAuditLogs(auditRes.data)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(extractApiError(err, "Failed to load admin overview"))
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
          <p className="mt-2 text-sm text-gray-600">Loading admin dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-sm text-gray-600 mt-0.5">Usage metrics, service health, and security audit trail</p>
        </div>
        <Button onClick={() => navigate("/user-management")}>Manage Users</Button>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Users (Active / Total)</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">
            {stats?.active_users ?? 0} / {stats?.total_users ?? 0}
          </div>
        </div>
        <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Meetings (Active / Total)</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">
            {stats?.active_meetings ?? 0} / {stats?.total_meetings ?? 0}
          </div>
        </div>
        <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Chat Messages</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{stats?.total_messages ?? 0}</div>
        </div>
        <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Shared Files</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{stats?.total_files ?? 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg border border-gray-200 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">PostgreSQL Database</span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              stats?.database_status === "healthy"
                ? "bg-green-100 text-green-700"
                : "bg-red-100 text-red-700"
            }`}
          >
            {stats?.database_status || "unknown"}
          </span>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">Redis Coordination</span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              stats?.redis_status === "healthy"
                ? "bg-green-100 text-green-700"
                : "bg-amber-100 text-amber-700"
            }`}
          >
            {stats?.redis_status || "unknown"}
          </span>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200 flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">LiveKit Media SFU</span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              stats?.livekit_status === "healthy"
                ? "bg-green-100 text-green-700"
                : "bg-amber-100 text-amber-700"
            }`}
          >
            {stats?.livekit_status || "unknown"}
          </span>
        </div>
      </div>

      <section className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Recent Audit Logs</h2>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-6 text-sm text-gray-500 text-center">No audit events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium text-gray-600">Timestamp</th>
                  <th className="px-4 py-2.5 font-medium text-gray-600">Action</th>
                  <th className="px-4 py-2.5 font-medium text-gray-600">Actor ID</th>
                  <th className="px-4 py-2.5 font-medium text-gray-600">IP</th>
                  <th className="px-4 py-2.5 font-medium text-gray-600">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5 whitespace-nowrap text-gray-500">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-medium text-gray-900">{log.action}</td>
                    <td className="px-4 py-2.5 text-gray-700">{log.actor_id ?? "—"}</td>
                    <td className="px-4 py-2.5 text-gray-500">{log.ip_address || "—"}</td>
                    <td className="px-4 py-2.5 text-gray-600 max-w-md truncate">{log.details || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default AdminDashboardPage
