/** Login page for harvik_space. */

import React, { useState } from "react"
import axios from "axios"
import { Alert, Button, Input, Form, Label, FormField } from "@/components/ui"
import { useNavigate } from "react-router-dom"

function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const response = await axios.post("/token", {
        username: email,
        password: password,
      })

      const token = response.data.access_token
      localStorage.setItem("access_token", token)
      navigate("/dashboard")
    } catch (err: any) {
      setError("Invalid email or password. Please try again.")
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-lg shadow-xl max-w-md w-full">
        <h2 className="text-2xl font-bold text-center mb-6">Sign In</h2>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-100 text-red-800">
            <strong>{error}</strong>
          </div>
        )}

        <Form onSubmit={handleLogin} noValidate>
          <FormField>
            <Label>Email</Label>
            <Input
              type="email"
              placeholder="name@harvik.space"
              value={email}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
              required
            />
          </FormField>

          <FormField>
            <Label>Password</Label>
            <Input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
              required
            />
          </FormField>

          <Button type="submit" className="w-full mt-4">
            {loading ? "Signing in..." : "Sign In"}
          </Button>
        </Form>

        <div className="mt-6 text-center text-sm">
          <a href="/register" className="underline text-primary">
            Create an account
          </a>
        </div>
      </div>
    </div>
  )
}

export default LoginPage