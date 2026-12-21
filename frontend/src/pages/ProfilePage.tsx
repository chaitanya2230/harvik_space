import React, { useEffect, useState } from "react"
import { useDispatch } from "react-redux"

import {
  Alert,
  Button,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  StatusBadge,
  UserAvatar,
} from "@/components/ui"
import { apiClient, extractApiError, UserProfile } from "@/lib/api"
import { setUser as setReduxUser } from "@/redux/authSlice"

function ProfilePage() {
  const dispatch = useDispatch()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [fullName, setFullName] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    apiClient
      .get<UserProfile>("/api/user/profile")
      .then((response) => {
        if (!active) return
        setProfile(response.data)
        setFullName(response.data.full_name)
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

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) {
      setError("Full name cannot be empty.")
      return
    }
    setSaving(true)
    setError(null)
    setSuccess(null)

    try {
      const response = await apiClient.put<UserProfile>("/api/user/profile", {
        full_name: fullName.trim(),
      })
      setProfile(response.data)
      setFullName(response.data.full_name)
      dispatch(setReduxUser(response.data))
      setSuccess("Profile updated successfully.")
    } catch (err) {
      setError(extractApiError(err, "Failed to update profile"))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <LoadingState label="Loading profile..." />
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <PageHeader
        title="My Profile"
        description="Manage your workspace display name and view your assigned permissions."
      />

      {error && <Alert variant="destructive">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
        <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
          <UserAvatar name={profile?.full_name} size="xl" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                {profile?.full_name || "Employee"}
              </h2>
              {profile?.role && <StatusBadge status={profile.role} />}
              <StatusBadge status={profile?.is_active ? "Active" : "Inactive"} showDot />
            </div>
            <p className="text-sm text-slate-500 truncate">{profile?.email}</p>
          </div>
        </div>

        <form onSubmit={handleUpdate} className="space-y-4">
          <FormField id="profile-name" label="Full Name" required>
            <Input
              id="profile-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="profile-email" label="Email">
              <Input id="profile-email" value={profile?.email || ""} disabled />
            </FormField>
            <FormField id="profile-role" label="Role">
              <Input id="profile-role" value={profile?.role || ""} disabled />
            </FormField>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default ProfilePage
