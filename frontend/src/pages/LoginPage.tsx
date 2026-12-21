import React, { useState } from "react"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router-dom"
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react"

import { Alert, Button, Input, Label } from "@/components/ui"
import { apiClient, extractApiError, runtimeApiConfigError, UserProfile } from "@/lib/api"
import { login } from "@/redux/authSlice"

function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const dispatch = useDispatch()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (runtimeApiConfigError) {
      setError(runtimeApiConfigError)
      return
    }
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white shadow-surface">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M6 5v14M18 5v14M6 12h12" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            harvik_space
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with your Harvik Technologies account
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-surface">
          {(runtimeApiConfigError || error) && (
            <Alert variant="destructive" className="mb-5">
              {runtimeApiConfigError || error}
            </Alert>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Company Email</Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="login-email"
                  type="email"
                  placeholder="name@harvik.space"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  className="pl-9 h-10"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Password</Label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <Input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pl-9 pr-10 h-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide passphrase" : "Show passphrase"}
                  aria-pressed={showPassword}
                  className="absolute right-2.5 top-2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <Button type="submit" disabled={loading} className="w-full h-10 mt-2">
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Employee accounts are provisioned by your Harvik administrator.</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
