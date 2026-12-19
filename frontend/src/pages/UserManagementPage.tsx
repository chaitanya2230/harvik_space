/** User Management page - admin only. */

import React, { useState, useEffect } from "react"
import axios from "axios"
import { Button, Input, Label, Form } from "@/components/ui"
import { useNavigate } from "react-router-dom"

function UserManagementPage() {
  const [users, setUsers] = useState<{ id: number; fullName: string; email: string; role: string; isActive: boolean }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newUser, setNewUser] = useState({
    fullName: "",
    email: "",
    role: "EMPLOYEE",
  })
  const navigate = useNavigate()

  useEffect(() => {
    const token = localStorage.getItem("access_token")
    if (!token) {
      navigate("/login")
      return
    }

    axios
      .get("/api/users", {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        setUsers(response.data)
        setLoading(false)
      })
      .catch((err) => {
        setError("Failed to load users")
        setLoading(false)
        navigate("/login")
      })
  }, [navigate])

  const handleDelete = async (userId: number) => {
    if (!window.confirm("Are you sure you want to delete this user?")) return
    const token = localStorage.getItem("access_token")
    if (!token) return

    setLoading(true)
    try {
      await axios.delete(`/api/users/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setUsers(users.filter((u) => u.id !== userId))
      setLoading(false)
    } catch (err: any) {
      setError("Failed to delete user")
      setLoading(false)
    }
  }

  const handleRoleChange = async (userId: number, newRole: string) => {
    const token = localStorage.getItem("access_token")
    if (!token) return

    setLoading(true)
    try {
      await axios.put(`/api/users/${userId}/role`, { role: newRole }, {
        headers: { Authorization: `Bearer ${token}` },
      })
      setUsers(users.map((u) => (u.id === userId ? { ...u, role: newRole } : u)))
      setLoading(false)
    } catch (err: any) {
      setError("Failed to update role")
      setLoading(false)
    }
  }

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault()
    const token = localStorage.getItem("access_token")
    if (!token) return

    try {
      const response = await axios.post(
        "/api/users",
        newUser,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      setUsers([...users, response.data])
      setNewUser({ fullName: "", email: "", role: "EMPLOYEE" })
    } catch (err: any) {
      setError("Failed to add user")
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="mt-2 text-gray-600">Loading users...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mb-4 p-3 rounded bg-red-100 text-red-800">
        <strong>{error}</strong>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <nav className="bg-white p-4 sticky top-0 border-b">
        <h3 className="text-lg font-bold text-gray-900">User Management</h3>
      </nav>

      {error && (
        <div className="mb-4 p-3 rounded bg-red-100 text-red-800">
          <strong>{error}</strong>
        </div>
      )}

      <div className="p-4">
        <h2 className="text-2xl font-bold mb-4">User Management</h2>

        {/* User table */}
        {users.length > 0 ? (
          <table className="w-full border-collapse border border-gray-200">
            <thead>
              <tr className="bg-gray-100 border-b">
                <th className="p-3 text-left text-sm font-medium text-gray-600 border-b">Name</th>
                <th className="p-3 text-left text-sm font-medium text-gray-600 border-b">Email</th>
                <th className="p-3 text-left text-sm font-medium text-gray-600 border-b">Role</th>
                <th className="p-3 text-left text-sm font-medium text-gray-600 border-b">Status</th>
                <th className="p-3 text-left text-sm font-medium text-gray-600 border-b">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b hover:bg-gray-50">
                  <td className="p-3">{user.fullName}</td>
                  <td className="p-3">{user.email}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${user.role === "ADMIN" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-700"}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${user.isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                      {user.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="p-3">
                    <Button
                      onClick={() => handleRoleChange(user.id, user.role === "ADMIN" ? "EMPLOYEE" : "ADMIN")}
                      variant="outline"
                      size="sm"
                    >
                      {user.role === "ADMIN" ? "Demote" : "Promote"}
                    </Button>{" "}
                    <Button
                      onClick={() => handleDelete(user.id)}
                      variant="destructive"
                      size="sm"
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-gray-500 text-center py-8">No users found</p>
        )}

        {/* Add new user form */}
        <div className="mt-8">
          <h4 className="text-lg font-medium mb-3">Add New User</h4>
          <Form onSubmit={handleAddUser} noValidate>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col">
                <Label>Full Name</Label>
                <Input
                  placeholder="Full name"
                  value={newUser.fullName}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewUser({ ...newUser, fullName: e.target.value })}
                  required
                />
              </div>
              <div className="flex flex-col">
                <Label>Email</Label>
                <Input
                  placeholder="email@harvik.space"
                  type="email"
                  value={newUser.email}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewUser({ ...newUser, email: e.target.value })}
                  required
                />
              </div>
              <div className="flex flex-col">
                <Label>Role</Label>
                <Input
                  placeholder="EMPLOYEE or ADMIN"
                  value={newUser.role}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewUser({ ...newUser, role: e.target.value })}
                  required
                />
              </div>
              <div className="flex flex-col">
                <Label className="hidden">&nbsp;</Label>
                <Button type="submit" className="mt-8 w-full">
                  Add User
                </Button>
              </div>
            </div>
          </Form>
        </div>
      </div>
    </div>
  )
}

export default UserManagementPage