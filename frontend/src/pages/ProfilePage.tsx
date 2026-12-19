/** Profile page for harvik_space. */

import React, { useState, useEffect } from "react"
import axios from "axios"
import { Alert, Button, Form, Input, Label, Spinner, FormField } from "@/components/ui"
import { useNavigate } from "react-router-dom"

function ProfilePage() {
  const [user, setUser] = useState({
    fullName: "",
    email: "",
    role: "EMPLOYEE",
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

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const response = await axios.put("/api/user/profile", user, {
        headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` },
      })
      setUser(response.data)
      setLoading(false)
    } catch (err: any) {
      setError("Failed to update profile")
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
        <h2 className="text-2xl font-bold text-center mb-6">My Profile</h2>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-100 text-red-800">
            <strong>{error}</strong>
          </div>
        )}

        <Form onSubmit={handleUpdate} noValidate>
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
            <Label>Role</Label>
            <Input
              value={user.role}
              disabled
            />
          </FormField>

          <Button type="submit" className="w-full mt-4">
            Update Profile
          </Button>
        </Form>
      </div>
    </div>
  )
}

export default ProfilePage