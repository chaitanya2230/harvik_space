/** Main application component for harvik_space. */

import React, { useEffect } from "react"
import axios from "axios"
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom"
import { useSelector } from "react-redux"

// UI components
import Sidebar from "@/components/Sidebar"
import Header from "@/components/Header"

// Pages
import LoginPage from "@/pages/LoginPage"
import DashboardPage from "@/pages/DashboardPage"
import ProfilePage from "@/pages/ProfilePage"
import UserManagementPage from "@/pages/UserManagementPage"
import SettingsPage from "@/pages/SettingsPage"
import MeetingLobbyPage from "@/pages/MeetingLobbyPage"
import MeetingRoomPage from "@/pages/MeetingRoomPage"
import ChatPage from "@/pages/ChatPage"

// Types
import { RootState } from "@/redux/store"

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useSelector((state: RootState) => state.auth)
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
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

function App() {
  const { token, isAuthenticated } = useSelector((state: RootState) => state.auth)

  // Set auth token for API requests
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`
    } else {
      delete axios.defaults.headers.common["Authorization"]
    }
  }, [token])

  return (
    <Router>
      <div className="min-h-screen bg-gray-100">
        <Header />

        <div className="flex">
          <Sidebar />
          <main className="flex-1 p-4 md:p-8">
            <Routes>
              {/* Public routes */}
              <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />

              {/* Protected routes */}
              <Route path="/" element={<ProtectedRoute><Outlet /></ProtectedRoute>}>
                <Route index element={<DashboardPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="user-management" element={<UserManagementPage />} />
                <Route path="meetings" element={<MeetingLobbyPage />} />
                <Route path="meetings/:meetingId" element={<MeetingRoomPage />} />
                <Route path="chat" element={<ChatPage />} />
              </Route>
            </Routes>
          </main>
        </div>
      </div>
    </Router>
  )
}

export default App