import { useCallback, useEffect, useState } from "react"
import { FileText } from "lucide-react"

import {
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SearchInput,
  StatusBadge,
} from "@/components/ui"
import { apiClient, extractApiError } from "@/lib/api"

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

function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [actionFilter, setActionFilter] = useState("all")

  const loadAuditLogs = useCallback(async () => {
    try {
      const response = await apiClient.get<AuditEntry[]>("/api/audit?limit=100")
      setLogs(response.data)
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load audit logs"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAuditLogs()
  }, [loadAuditLogs])

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action)))

  const filtered = logs.filter((entry) => {
    if (actionFilter !== "all" && entry.action !== actionFilter) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      entry.action.toLowerCase().includes(q) ||
      (entry.details || "").toLowerCase().includes(q) ||
      (entry.ip_address || "").toLowerCase().includes(q) ||
      String(entry.actor_id ?? "").includes(q)
    )
  })

  const columns: DataTableColumn<AuditEntry>[] = [
    {
      key: "timestamp",
      header: "Timestamp",
      render: (entry) => (
        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
          {new Date(entry.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (entry) => (
        <StatusBadge
          status={entry.action}
          tone={
            entry.action.includes("fail") || entry.action.includes("delete")
              ? "danger"
              : entry.action.includes("create") || entry.action.includes("login")
              ? "info"
              : "neutral"
          }
          className="font-mono text-[11px]"
        />
      ),
    },
    {
      key: "actor",
      header: "Actor",
      render: (entry) => (
        <span className="text-xs font-medium text-slate-700 tabular-nums">
          {entry.actor_id ? `User #${entry.actor_id}` : "System"}
        </span>
      ),
    },
    {
      key: "target",
      header: "Target",
      render: (entry) => (
        <span className="text-xs text-slate-600">
          {entry.target_type ? `${entry.target_type}${entry.target_id ? ` #${entry.target_id}` : ""}` : "—"}
        </span>
      ),
    },
    {
      key: "ip",
      header: "IP Address",
      render: (entry) => (
        <span className="font-mono text-xs text-slate-500">{entry.ip_address || "—"}</span>
      ),
    },
    {
      key: "details",
      header: "Details",
      render: (entry) => (
        <span className="text-xs text-slate-600 block max-w-md truncate">
          {entry.details || "—"}
        </span>
      ),
    },
  ]

  if (loading) {
    return <LoadingState label="Loading security audit logs..." />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Security-sensitive authentication, role management, and meeting lifecycle events."
      />

      {error && <ErrorState message={error} onRetry={() => void loadAuditLogs()} />}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="audit-action-filter" className="text-xs font-medium text-slate-500">
            Filter event:
          </label>
          <select
            id="audit-action-filter"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="all">All events ({logs.length})</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search actor ID, IP, action, details..."
          containerClassName="w-full sm:w-80"
        />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        getRowKey={(entry) => entry.id}
        emptyState={
          <EmptyState
            icon={FileText}
            title="No audit logs matched"
            description="Adjust filters or wait for recorded workspace events."
          />
        }
      />
    </div>
  )
}

export default AuditLogsPage
