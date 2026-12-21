import React, { useEffect, useRef, useState } from "react"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router-dom"
import { KeyRound, UserCheck } from "lucide-react"

import {
  Alert,
  Button,
  FormField,
  Input,
  LoadingState,
  PageHeader,
} from "@/components/ui"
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
  const redirectTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current)
        redirectTimerRef.current = null
      }
    }
  }, [])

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
    if (!fullName.trim()) {
      setError("Full name cannot be empty.")
      return
    }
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
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current)
      }
      redirectTimerRef.current = window.setTimeout(() => {
        redirectTimerRef.current = null
        dispatch(logout())
        navigate("/login")
      }, 1200)
    } catch (err) {
      setError(extractApiError(err, "Failed to change password. Current password may be incorrect."))
    }
  }

  if (loading) {
    return <LoadingState label="Loading account settings..." />
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader
        title="Settings"
        description="Update account identity details and rotate your password."
      />

      {error && <Alert variant="destructive">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <form
        onSubmit={handleUpdateProfile}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <UserCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Account Details</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="settings-name" label="Full Name" required>
            <Input
              id="settings-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </FormField>
          <FormField id="settings-email" label="Email">
            <Input id="settings-email" value={email} disabled />
          </FormField>
        </div>

        <div className="flex justify-end">
          <Button type="submit">Save Profile</Button>
        </div>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <KeyRound className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
        </div>
        <p className="text-xs text-slate-500">
          Changing your password immediately revokes existing sessions and active WebSockets.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="settings-cur-pw" label="Current Password" required>
            <Input
              id="settings-cur-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </FormField>
          <FormField id="settings-new-pw" label="New Password (min 8 chars)" required>
            <Input
              id="settings-new-pw"
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </FormField>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="outline">
            Change Password
          </Button>
        </div>
      </form>
    </div>
  )
}

export default SettingsPage
