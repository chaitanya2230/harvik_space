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

import AppHeader from "@/components/AppHeader"
import AppSidebar from "@/components/AppSidebar"
import { Alert, LoadingState } from "@/components/ui"
import { apiClient, runtimeApiConfigError, UserProfile } from "@/lib/api"
import { RealtimeProvider } from "@/lib/realtime"
import { logout, setUser } from "@/redux/authSlice"
import { RootState } from "@/redux/store"

import AdminDashboardPage from "@/pages/AdminDashboardPage"
import AuditLogsPage from "@/pages/AuditLogsPage"
import ChatPage from "@/pages/ChatPage"
import DashboardPage from "@/pages/DashboardPage"
import FilesPage from "@/pages/FilesPage"
import InvitationsPage from "@/pages/InvitationsPage"
import LoginPage from "@/pages/LoginPage"
import MeetingLobbyPage from "@/pages/MeetingLobbyPage"
import MeetingRoomPage from "@/pages/MeetingRoomPage"
import MeetingsPage from "@/pages/MeetingsPage"
import NotificationsPage from "@/pages/NotificationsPage"
import ProfilePage from "@/pages/ProfilePage"
import SettingsPage from "@/pages/SettingsPage"
import UserManagementPage from "@/pages/UserManagementPage"

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth)
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return <>{children}</>
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, token } = useSelector((state: RootState) => state.auth)

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (token && !user) {
    return <LoadingState label="Verifying administrator permissions..." />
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("harvik_sidebar_collapsed") === "true"
    } catch {
      return false
    }
  })
  const location = useLocation()

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem("harvik_sidebar_collapsed", String(next))
      } catch {
        // Ignore storage quota errors
      }
      return next
    })
  }

  const isInActiveMeeting = /^\/meetings\/\d+$/.test(location.pathname)

  return (
    <RealtimeProvider>
      {isInActiveMeeting ? (
        <Outlet />
      ) : (
        <div className="min-h-screen bg-background flex flex-col">
          <div className="flex flex-1 min-h-0">
            <AppSidebar
              user={user}
              collapsed={sidebarCollapsed}
              onToggleCollapse={toggleSidebarCollapse}
              mobileOpen={mobileNavOpen}
              onCloseMobile={() => setMobileNavOpen(false)}
            />
            <div className="flex-1 flex flex-col min-w-0">
              <AppHeader
                user={user}
                onLogout={() => dispatch(logout())}
                onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
              />
              <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
                {runtimeApiConfigError && (
                  <Alert variant="destructive" className="mb-4 max-w-6xl mx-auto">
                    {runtimeApiConfigError}
                  </Alert>
                )}
                <Outlet />
              </main>
            </div>
          </div>
        </div>
      )}
    </RealtimeProvider>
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
          <Route path="files" element={<FilesPage />} />
          <Route
            path="user-management"
            element={
              <AdminRoute>
                <UserManagementPage />
              </AdminRoute>
            }
          />
          <Route
            path="audit-logs"
            element={
              <AdminRoute>
                <AuditLogsPage />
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
