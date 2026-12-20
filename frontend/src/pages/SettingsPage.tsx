/** Settings page for harvik_space. */

import React, { useEffect, useState } from "react"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router-dom"

import { Alert, Button, Input, Label } from "@/components/ui"
import { apiClient, extractApiError, UserProfile } from "@/lib/api"
import { logout, setUser as setReduxUser } from "@/redux/authSlice"

function SettingsPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    apiClient
      .get<UserProfile>("/api/user/profile")
      .then((response) => {
        if (!active) return
        setFullName(response.data.full_name)
        setEmail(response.data.email)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(extractApiError(err, "Failed to load profile"))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    try {
      const res = await apiClient.put<UserProfile>("/api/user/profile", {
        full_name: fullName.trim(),
      })
      dispatch(setReduxUser(res.data))
      setSuccess("Profile name updated.")
    } catch (err) {
      setError(extractApiError(err, "Failed to update profile"))
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.")
      return
    }

    try {
      await apiClient.put("/api/user/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      })
      setCurrentPassword("")
      setNewPassword("")
      setSuccess("Password changed. Please sign in again with your new password.")
      setTimeout(() => {
        dispatch(logout())
        navigate("/login")
      }, 1200)
    } catch (err) {
      setError(extractApiError(err, "Failed to change password. Current password may be incorrect."))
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
    <div className="max-w-lg mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>

      {error && <Alert variant="destructive">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <form
        onSubmit={handleUpdateProfile}
        className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-4"
      >
        <h2 className="text-base font-semibold text-gray-900">Account Details</h2>
        <div>
          <Label htmlFor="settings-name">Full Name</Label>
          <Input
            id="settings-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="settings-email">Email</Label>
          <Input id="settings-email" value={email} disabled />
        </div>
        <Button type="submit" className="w-full">
          Save Profile
        </Button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-4"
      >
        <h2 className="text-base font-semibold text-gray-900">Change Password</h2>
        <div>
          <Label htmlFor="settings-cur-pw">Current Password</Label>
          <Input
            id="settings-cur-pw"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="settings-new-pw">New Password (min 8 chars)</Label>
          <Input
            id="settings-new-pw"
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
        </div>
        <Button type="submit" variant="outline" className="w-full">
          Change Password
        </Button>
      </form>
    </div>
  )
}

export default SettingsPage
