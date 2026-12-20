/** Profile page for harvik_space. */

import React, { useEffect, useState } from "react"
import { useDispatch } from "react-redux"

import { Alert, Button, Input, Label } from "@/components/ui"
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
    if (!fullName.trim()) return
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
    return (
      <div className="flex items-center justify-center py-16">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto bg-white p-6 rounded-lg border border-gray-200 shadow-sm space-y-5">
      <h1 className="text-2xl font-bold text-gray-900">My Profile</h1>

      {error && <Alert variant="destructive">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <form onSubmit={handleUpdate} className="space-y-4">
        <div>
          <Label htmlFor="profile-name">Full Name</Label>
          <Input
            id="profile-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>

        <div>
          <Label htmlFor="profile-email">Email</Label>
          <Input id="profile-email" value={profile?.email || ""} disabled />
        </div>

        <div>
          <Label htmlFor="profile-role">Role</Label>
          <Input id="profile-role" value={profile?.role || ""} disabled />
        </div>

        <Button type="submit" disabled={saving} className="w-full">
          {saving ? "Saving..." : "Update Profile"}
        </Button>
      </form>
    </div>
  )
}

export default ProfilePage
