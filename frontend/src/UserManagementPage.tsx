/** User Management page - admin only. */

import React, { useState, useEffect } from "react"
import axios from "axios"
import { Alert, Button, Table, TableBody, TableHeader, TableRow, TableCell, Icon } from "react-bootstrap"
import { useNavigate, useParams } from "react-router-dom"
import { FiX, FiCheck, FiXCircle } from "react-icons/fi"

function UserManagementPage() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingUser, setEditingUser] = useState(null)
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
  }, [navigate, token])

  const handleDelete = async (userId: string) => {
    if (!window.confirm("Are you sure you want to delete this user?")) return
    setLoading(true)
    try {
      await axios.delete(`/api/users/${userId}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      })
      setUsers(users.filter((u) => u.id !== userId))
      setLoading(false)
    } catch (err: any) {
      setError("Failed to delete user")
      setLoading(false)
    }
  }

  const handleRoleChange = async (userId: string, newRole: string) => {
    setLoading(true)
    try {
      await axios.put(`/api/users/${userId}/role`, { role: newRole }, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      })
      setUsers(users.map((u) => (u.id === userId ? { ...u, role: newRole } : u)))
      setLoading(false)
    } catch (err: any) {
      setError("Failed to update role")
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <Spinner />
    </div>
  }

  if (error) {
    return (
      <div className="mb-4 p-3 rounded bg-red-100 text-red-800">
        <strong>{error}</strong>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <nav className="bg-white p-4 sticky top-0">
        <h3 className="text-lg font-bold">User Management</h3>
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>{user.fullName}</TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    {user.role === "ADMIN" ? (
                      <FiCheck size={16} className="text-success" />
                    ) : (
                      <FiX size={16} className="text-muted" />
                    )}
                    {user.role}
                  </TableCell>
                  <TableCell>
                    {user.isActive ? (
                      <FiCheck size={16} className="text-success" />
                    ) : (
                      <FiXCircle size={16} className="text-danger" />
                    )}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      onClick={() => setEditingUser(user)}
                      variant="outline"
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDelete(user.id)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted">No users found</p>
        )}

        {/* Add new user form */}
        <div className="mt-6">
          <h4 className="text-lg font-medium mb-3">Add New User</h4>
          <Form>
            <Form.Field>
              <Label>Full Name</Label>
              <Input
                placeholder="Full name"
                value={newUser.fullName}
                onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                required
              />
            </Form.Field>
            <Form.Field>
              <Label>Email</Label>
              <Input
                placeholder="email@harvik.space"
                type="email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                required
              />
            </Form.Field>
            <Form.Field>
              <Label>Role</Label>
              <Input
                placeholder="EMPLOYEE or ADMIN"
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                required
              />
            </Form.Field>
            <Button type="submit" className="mt-3">
              Add User
            </Button>
          </Form>
        </div>
      </div>
    </div>
  )
}

export default UserManagementPage