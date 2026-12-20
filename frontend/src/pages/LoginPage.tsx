/** Login page for harvik_space. */

import React, { useState } from "react"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router-dom"

import { Button, Input, Label } from "@/components/ui"
import { apiClient, extractApiError, UserProfile } from "@/lib/api"
import { login } from "@/redux/authSlice"

function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const dispatch = useDispatch()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const formBody = new URLSearchParams()
      formBody.append("username", email.trim())
      formBody.append("password", password)

      const tokenResp = await apiClient.post<{ access_token: string; token_type: string }>(
        "/token",
        formBody,
        { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
      )

      const token = tokenResp.data.access_token
      localStorage.setItem("access_token", token)

      const profileResp = await apiClient.get<UserProfile>("/api/user/profile", {
        headers: { Authorization: `Bearer ${token}` },
      })

      dispatch(login({ token, user: profileResp.data }))
      navigate("/dashboard", { replace: true })
    } catch (err: unknown) {
      localStorage.removeItem("access_token")
      setError(extractApiError(err, "Invalid email or password. Please try again."))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-xl shadow-md border border-gray-200 max-w-md w-full">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">harvik_space</h1>
          <p className="text-sm text-gray-600 mt-1">Sign in with your Harvik Technologies account</p>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-red-800 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <Label htmlFor="login-email">Company Email</Label>
            <Input
              id="login-email"
              type="email"
              placeholder="name@harvik.space"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div>
            <Label htmlFor="login-password">Password</Label>
            <Input
              id="login-password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-gray-500">
          Employee accounts are provisioned by your Harvik administrator.
        </p>
      </div>
    </div>
  )
}

export default LoginPage
