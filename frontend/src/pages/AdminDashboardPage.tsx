import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  Activity,
  Database,
  FileText,
  FolderOpen,
  MessageSquare,
  Radio,
  Server,
  Users,
  Video,
} from "lucide-react"

import {
  Alert,
  Button,
  DataTable,
  DataTableColumn,
  EmptyState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/ui"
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

  const auditColumns: DataTableColumn<AuditEntry>[] = [
    {
      key: "timestamp",
      header: "Timestamp",
      render: (log) => (
        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
          {new Date(log.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (log) => (
        <span className="font-mono text-xs font-medium text-slate-900">{log.action}</span>
      ),
    },
    {
      key: "actor",
      header: "Actor ID",
      render: (log) => (
        <span className="text-xs text-slate-700 tabular-nums">{log.actor_id ?? "—"}</span>
      ),
    },
    {
      key: "ip",
      header: "IP",
      render: (log) => (
        <span className="font-mono text-xs text-slate-500">{log.ip_address || "—"}</span>
      ),
    },
    {
      key: "details",
      header: "Details",
      render: (log) => (
        <span className="text-xs text-slate-600 block max-w-md truncate">{log.details || "—"}</span>
      ),
    },
  ]

  if (loading) {
    return <LoadingState label="Loading admin dashboard..." />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Admin Dashboard"
        description="Usage metrics, live service health, and security audit trail."
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("/audit-logs")}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              Full Audit Logs
            </Button>
            <Button onClick={() => navigate("/user-management")}>
              <Users className="h-4 w-4" aria-hidden="true" />
              Manage Users
            </Button>
          </>
        }
      />

      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Users (Active / Total)"
          value={`${stats?.active_users ?? 0} / ${stats?.total_users ?? 0}`}
          icon={Users}
          tone="blue"
          onClick={() => navigate("/user-management")}
        />
        <StatCard
          label="Meetings (Active / Total)"
          value={`${stats?.active_meetings ?? 0} / ${stats?.total_meetings ?? 0}`}
          icon={Video}
          tone="emerald"
        />
        <StatCard
          label="Chat Messages"
          value={stats?.total_messages ?? 0}
          helper={`${stats?.total_conversations ?? 0} conversations`}
          icon={MessageSquare}
          tone="slate"
        />
        <StatCard
          label="Shared Files"
          value={stats?.total_files ?? 0}
          icon={FolderOpen}
          tone="amber"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <Database className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-700">PostgreSQL Database</span>
          </div>
          <StatusBadge
            status={stats?.database_status || "unknown"}
            showDot
            tone={stats?.database_status === "healthy" ? "success" : "danger"}
          />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-700">Redis Coordination</span>
          </div>
          <StatusBadge
            status={stats?.redis_status || "unknown"}
            showDot
            tone={stats?.redis_status === "healthy" ? "success" : "warning"}
          />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <Radio className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-700">LiveKit Media SFU</span>
          </div>
          <StatusBadge
            status={stats?.livekit_status || "unknown"}
            showDot
            tone={stats?.livekit_status === "healthy" ? "success" : "warning"}
          />
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">Recent Audit Logs</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate("/audit-logs")}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            View all logs
          </button>
        </div>
        <DataTable
          data={auditLogs}
          columns={auditColumns}
          getRowKey={(log) => log.id}
          emptyState={
            <EmptyState
              icon={FileText}
              title="No audit events recorded yet"
              description="Administrative actions and authentication events will appear here."
            />
          }
        />
      </section>
    </div>
  )
}

export default AdminDashboardPage
