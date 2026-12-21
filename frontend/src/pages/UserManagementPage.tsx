import React, { useEffect, useState } from "react"
import { useSelector } from "react-redux"
import { UserPlus, Users } from "lucide-react"

import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  DataTableColumn,
  EmptyState,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  SearchInput,
  StatusBadge,
  UserAvatar,
} from "@/components/ui"
import { apiClient, extractApiError, UserProfile } from "@/lib/api"
import { RootState } from "@/redux/store"

function UserManagementPage() {
  const { user: currentUser } = useSelector((state: RootState) => state.auth)
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState<"all" | "ADMIN" | "EMPLOYEE">("all")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all")
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [newUser, setNewUser] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "EMPLOYEE",
  })

  const loadUsers = async () => {
    try {
      const response = await apiClient.get<UserProfile[]>("/api/users")
      setUsers(response.data)
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load users"))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadUsers()
  }, [])

  const handleDelete = (userId: number) => {
    setConfirmDeleteId(userId)
  }

  const executeDelete = async (userId: number) => {
    setError(null)
    setSuccess(null)
    try {
      await apiClient.delete(`/api/users/${userId}`)
      setUsers((prev) => prev.filter((u) => u.id !== userId))
      setSuccess("User deleted.")
    } catch (err) {
      setError(extractApiError(err, "Failed to delete user"))
    }
  }

  const handleRoleChange = async (userId: number, newRole: string) => {
    setError(null)
    setSuccess(null)
    try {
      const res = await apiClient.put<UserProfile>(`/api/users/${userId}/role`, {
        role: newRole,
      })
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)))
      setSuccess(`Updated role to ${newRole}.`)
    } catch (err) {
      setError(extractApiError(err, "Failed to update role"))
    }
  }

  const handleToggleActive = async (userId: number, nextActive: boolean) => {
    setError(null)
    setSuccess(null)
    try {
      const res = await apiClient.patch<UserProfile>(
        `/api/users/${userId}/active?is_active=${nextActive}`
      )
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)))
      setSuccess(nextActive ? "User activated." : "User deactivated.")
    } catch (err) {
      setError(extractApiError(err, "Failed to update account status"))
    }
  }

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (!newUser.full_name.trim()) {
      setError("Full name cannot be empty.")
      return
    }
    try {
      const response = await apiClient.post<UserProfile>("/api/users", {
        full_name: newUser.full_name.trim(),
        email: newUser.email.trim(),
        password: newUser.password,
        role: newUser.role,
      })
      setUsers((prev) => [...prev, response.data])
      setNewUser({ full_name: "", email: "", password: "", role: "EMPLOYEE" })
      setSuccess(`Created account for ${response.data.email}.`)
    } catch (err) {
      setError(extractApiError(err, "Failed to add user"))
    }
  }

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false
    if (statusFilter === "active" && !u.is_active) return false
    if (statusFilter === "inactive" && u.is_active) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  })

  const columns: DataTableColumn<UserProfile>[] = [
    {
      key: "name",
      header: "Employee",
      render: (u) => (
        <div className="flex items-center gap-3">
          <UserAvatar name={u.full_name} size="sm" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900 truncate">{u.full_name}</p>
            <p className="text-xs text-slate-500 truncate">{u.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <StatusBadge status={u.role} tone={u.role === "ADMIN" ? "info" : "neutral"} />
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <StatusBadge
          status={u.is_active ? "Active" : "Inactive"}
          tone={u.is_active ? "success" : "danger"}
          showDot
        />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cellClassName: "whitespace-nowrap",
      render: (u) => {
        const isSelf = currentUser?.id === u.id
        return (
          <div className="inline-flex items-center justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isSelf}
              onClick={() =>
                void handleRoleChange(u.id, u.role === "ADMIN" ? "EMPLOYEE" : "ADMIN")
              }
            >
              {u.role === "ADMIN" ? "Demote" : "Promote"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isSelf && u.is_active}
              onClick={() => void handleToggleActive(u.id, !u.is_active)}
            >
              {u.is_active ? "Deactivate" : "Activate"}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={isSelf}
              onClick={() => handleDelete(u.id)}
            >
              Delete
            </Button>
          </div>
        )
      },
    },
  ]

  if (loading) {
    return <LoadingState label="Loading employees..." />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="User Management"
        description="Provision employee accounts, assign roles, and enforce access control."
      />

      {error && <Alert variant="destructive">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as "all" | "ADMIN" | "EMPLOYEE")}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="all">All roles</option>
            <option value="ADMIN">ADMIN</option>
            <option value="EMPLOYEE">EMPLOYEE</option>
          </select>
          <select
            aria-label="Filter by account status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search name or email..."
          containerClassName="w-full sm:w-72"
        />
      </div>

      <DataTable
        data={filteredUsers}
        columns={columns}
        getRowKey={(u) => u.id}
        emptyState={
          <EmptyState
            icon={Users}
            title="No users found"
            description="Adjust search filters or create a new employee below."
          />
        }
      />

      <form
        onSubmit={handleAddUser}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <UserPlus className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Add New Employee</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <FormField id="add-user-name" label="Full Name" required>
            <Input
              id="add-user-name"
              placeholder="Full name"
              value={newUser.full_name}
              onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
              required
            />
          </FormField>
          <FormField id="add-user-email" label="Email" required>
            <Input
              id="add-user-email"
              placeholder="email@harvik.space"
              type="email"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              required
            />
          </FormField>
          <FormField id="add-user-password" label="Temporary Password" required>
            <Input
              id="add-user-password"
              type="password"
              minLength={8}
              placeholder="Min 8 characters"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              required
            />
          </FormField>
          <FormField id="add-user-role" label="Role">
            <select
              id="add-user-role"
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
            >
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </FormField>
        </div>

        <div className="flex justify-end">
          <Button type="submit">Create User</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete User"
        description="Are you sure you want to permanently delete this user account? Existing sessions will be terminated."
        confirmLabel="Delete User"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId === null) return
          const targetId = confirmDeleteId
          setConfirmDeleteId(null)
          void executeDelete(targetId)
        }}
      />
    </div>
  )
}

export default UserManagementPage
