/** Main application component for harvik_space. */

import React, { useEffect, useState } from "react"
import axios from "axios"
import { Alert, Outlet, NavLink, useLocation } from "react-router-dom"
import { useNavigate } from "react-router-dom"
import { useSelector, useDispatch } from "react-redux"
import { login, logout } from "redux/authSlice"

// UI components
import Sidebar from "components/Sidebar"
import Header from "components/Header"
import LoginPage from "pages/LoginPage"
import DashboardPage from "pages/DashboardPage"
import ProfilePage from "pages/ProfilePage"
import UserManagementPage from "pages/UserManagementPage"
import SettingsPage from "pages/SettingsPage"

// Types
import { RootState, AppDispatch } from "redux/store"

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated } = useSelector((state: RootState) => state.auth)
  const { token } = useSelector((state: RootState) => state.auth)

  useEffect(() => {
    if (!isAuthenticated && location.pathname !== "/login") {
      navigate("/login", { replace: true })
    }
  }, [isAuthenticated, location.pathname, navigate])

  return <Outlet />
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth)

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true })
    }
  }, [isAuthenticated, navigate])
}

function App() {
  const navigate = useNavigate()

  // Handle auth state from Redux
  const { isAuthenticated, token } = useSelector((state: RootState) => state.auth)

  // Set auth token for API requests
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`
    }
  }, [token])

  return (
    <div className="min-h-screen bg-gray-100">
      <Header />
      <Sidebar />

      <div className="p-4 md:p-8">
        <PublicRoute>
          <Outlet />
        </PublicRoute>

        {isAuthenticated && (
          <Outlet />
        )}

        {!isAuthenticated && (
          <Outlet />
        )}
      </div>
    }
  )
}

export default App