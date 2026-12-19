/** Settings page for harvik_space. */

import React, { useState, useEffect } from "react"
import axios from "axios"
import { Alert, Form, Input, Label, Button, Spinner, FormField } from "@/components/ui"
import { useNavigate } from "react-router-dom"

function SettingsPage() {
  const [user, setUser] = useState({
    fullName: "",
    email: "",
    currentPassword: "",
    newPassword: "",
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const token = localStorage.getItem("access_token")
    if (!token) {
      navigate("/login")
      return
    }

    axios
      .get("/api/user/profile", {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        setUser(response.data)
        setLoading(false)
      })
      .catch((err) => {
        setError("Failed to load profile")
        setLoading(false)
        navigate("/login")
      })
  }, [navigate])

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      await axios.put("/api/user/profile", { fullName: user.fullName }, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      })
      setLoading(false)
    } catch (err: any) {
      setError("Failed to update profile")
      setLoading(false)
    }
  }

  const handleChangePassword = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    if (user.newPassword.length < 6) {
      setError("Password must be at least 6 characters")
      setLoading(false)
      return
    }

    try {
      await axios.put("/api/user/change-password", {
        currentPassword: user.currentPassword,
        newPassword: user.newPassword,
      }, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      })
      setLoading(false)
    } catch (err: any) {
      setError("Failed to change password. Current password may be incorrect.")
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <Spinner />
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
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-lg shadow-xl max-w-md w-full">
        <h2 className="text-2xl font-bold text-center mb-6">Settings</h2>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-100 text-red-800">
            <strong>{error}</strong>
          </div>
        )}

        <Form onSubmit={handleUpdateProfile} noValidate>
          <FormField>
            <Label>Full Name</Label>
            <Input
              value={user.fullName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUser({ ...user, fullName: e.target.value })}
              required
            />
          </FormField>

          <FormField>
            <Label>Email</Label>
            <Input
              value={user.email}
              disabled
            />
          </FormField>

          <FormField>
            <Label>Current Password</Label>
            <Input
              type="password"
              placeholder="Current password"
              value={user.currentPassword}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUser({ ...user, currentPassword: e.target.value })}
              required
            />
          </FormField>

          <FormField>
            <Label>New Password</Label>
            <Input
              type="password"
              placeholder="New password (min 6 chars)"
              value={user.newPassword}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUser({ ...user, newPassword: e.target.value })}
              required
            />
          </FormField>

          <Button type="submit" className="w-full mb-3">
            Update Profile
          </Button>

          <Button type="button" onClick={handleChangePassword} className="w-full">
            Change Password
          </Button>
        </Form>
      </div>
    </div>
  )
}

export default SettingsPage