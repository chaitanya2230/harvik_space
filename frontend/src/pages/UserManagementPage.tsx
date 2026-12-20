/** User Management page - admin only. */

import React, { useEffect, useState } from "react"
import { useSelector } from "react-redux"

import { Alert, Button, ConfirmDialog, Input, Label } from "@/components/ui"
import { apiClient, extractApiError, UserProfile } from "@/lib/api"
import { RootState } from "@/redux/store"

function UserManagementPage() {
  const { user: currentUser } = useSelector((state: RootState) => state.auth)
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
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
    loadUsers()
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

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
        <p className="text-sm text-gray-600 mt-0.5">Provision employee accounts, manage roles, and control access</p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-x-auto">
        {users.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">Name</th>
                <th className="px-4 py-3 font-medium text-gray-600">Email</th>
                <th className="px-4 py-3 font-medium text-gray-600">Role</th>
                <th className="px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="px-4 py-3 font-medium text-gray-600 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => {
                const isSelf = currentUser?.id === u.id
                return (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{u.full_name}</td>
                    <td className="px-4 py-3 text-gray-600">{u.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          u.role === "ADMIN"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          u.is_active
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSelf}
                        onClick={() =>
                          handleRoleChange(u.id, u.role === "ADMIN" ? "EMPLOYEE" : "ADMIN")
                        }
                      >
                        {u.role === "ADMIN" ? "Demote" : "Promote"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSelf && u.is_active}
                        onClick={() => handleToggleActive(u.id, !u.is_active)}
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
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className="text-gray-500 text-center py-8">No users found.</p>
        )}
      </div>

      <form
        onSubmit={handleAddUser}
        className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-semibold text-gray-900">Add New Employee</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label htmlFor="add-user-name">Full Name</Label>
            <Input
              id="add-user-name"
              placeholder="Full name"
              value={newUser.full_name}
              onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="add-user-email">Email</Label>
            <Input
              id="add-user-email"
              placeholder="email@harvik.space"
              type="email"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="add-user-password">Temporary Password</Label>
            <Input
              id="add-user-password"
              type="password"
              minLength={8}
              placeholder="Min 8 characters"
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="add-user-role">Role</Label>
            <select
              id="add-user-role"
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              className="mt-1 w-full h-10 rounded-md border border-input bg-white px-3 text-sm"
            >
              <option value="EMPLOYEE">EMPLOYEE</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit">Create User</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete User"
        description="Are you sure you want to permanently delete this user account?"
        confirmLabel="Delete User"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId === null) return
          const targetId = confirmDeleteId
          setConfirmDeleteId(null)
          executeDelete(targetId)
        }}
      />
    </div>
  )
}

export default UserManagementPage
