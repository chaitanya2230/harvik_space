/** Main application component for harvik_space. */

import React, { useEffect, useState } from "react"
import {
  BrowserRouter as Router,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom"
import { useDispatch, useSelector } from "react-redux"

import Sidebar from "@/components/Sidebar"
import Header from "@/components/Header"
import { apiClient, UserProfile } from "@/lib/api"
import { logout, setUser } from "@/redux/authSlice"
import { RootState } from "@/redux/store"

import LoginPage from "@/pages/LoginPage"
import DashboardPage from "@/pages/DashboardPage"
import ProfilePage from "@/pages/ProfilePage"
import UserManagementPage from "@/pages/UserManagementPage"
import SettingsPage from "@/pages/SettingsPage"
import MeetingsPage from "@/pages/MeetingsPage"
import MeetingLobbyPage from "@/pages/MeetingLobbyPage"
import MeetingRoomPage from "@/pages/MeetingRoomPage"
import ChatPage from "@/pages/ChatPage"
import InvitationsPage from "@/pages/InvitationsPage"
import NotificationsPage from "@/pages/NotificationsPage"
import AdminDashboardPage from "@/pages/AdminDashboardPage"

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth)
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <>{children}</>
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth)

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (user && user.role !== "ADMIN") {
    return <Navigate to="/dashboard" replace />
  }

  return <>{children}</>
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth)

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  return <>{children}</>
}

function AuthenticatedShell() {
  const dispatch = useDispatch()
  const { user } = useSelector((state: RootState) => state.auth)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const location = useLocation()

  const isInActiveMeeting = /^\/meetings\/\d+$/.test(location.pathname)

  if (isInActiveMeeting) {
    return <Outlet />
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <Header
        user={user}
        onLogout={() => dispatch(logout())}
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
      />
      <div className="flex flex-1 min-h-0">
        <Sidebar
          user={user}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />
        <main className="flex-1 p-4 md:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function App() {
  const dispatch = useDispatch()
  const { token, user } = useSelector((state: RootState) => state.auth)

  useEffect(() => {
    let active = true
    if (token && !user) {
      apiClient
        .get<UserProfile>("/api/user/profile")
        .then((res) => {
          if (active) {
            dispatch(setUser(res.data))
          }
        })
        .catch(() => {
          if (active) {
            dispatch(logout())
          }
        })
    }
    return () => {
      active = false
    }
  }, [token, user, dispatch])

  useEffect(() => {
    const interceptorId = apiClient.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error?.response?.status === 401 && localStorage.getItem("access_token")) {
          dispatch(logout())
        }
        return Promise.reject(error)
      }
    )
    return () => {
      apiClient.interceptors.response.eject(interceptorId)
    }
  }, [dispatch])

  return (
    <Router>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AuthenticatedShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="meetings" element={<MeetingsPage />} />
          <Route path="meetings/:meetingId/lobby" element={<MeetingLobbyPage />} />
          <Route path="meetings/:meetingId" element={<MeetingRoomPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="invitations" element={<InvitationsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route
            path="user-management"
            element={
              <AdminRoute>
                <UserManagementPage />
              </AdminRoute>
            }
          />
          <Route
            path="admin"
            element={
              <AdminRoute>
                <AdminDashboardPage />
              </AdminRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Router>
  )
}

export default App
