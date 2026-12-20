import React, { useState } from "react"
import { useNavigate } from "react-router-dom"
import NotificationBadge from "@/components/NotificationBadge"
import { apiClient, UserProfile } from "@/lib/api"

interface HeaderProps {
  user?: UserProfile | null
  onLogout?: () => void
  onToggleMobileNav?: () => void
}

export const Header: React.FC<HeaderProps> = ({ user, onLogout, onToggleMobileNav }) => {
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = async () => {
    try {
      await apiClient.post("/logout")
    } catch {
      // Best-effort server revocation
    }
    setUserMenuOpen(false)
    if (onLogout) onLogout()
    navigate("/login")
  }

  return (
    <header className="sticky top-0 z-20 bg-white border-b border-gray-200">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          {onToggleMobileNav && (
            <button
              type="button"
              onClick={onToggleMobileNav}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-md text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span aria-hidden="true">☰</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="text-lg font-bold text-gray-900 hover:text-primary transition-colors"
          >
            harvik_space
          </button>
        </div>

        <div className="flex items-center gap-3 relative">
          <NotificationBadge />
          <button
            type="button"
            aria-label="Open user menu"
            aria-expanded={userMenuOpen}
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-full hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold">
              {user?.full_name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div className="text-sm font-medium text-gray-900 hidden sm:block">
              {user?.full_name || "Loading..."}
            </div>
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 top-12 w-56 bg-white border border-gray-200 rounded-lg shadow-lg py-2 z-30">
              <div className="px-4 py-2 border-b border-gray-100">
                <p className="text-sm font-medium text-gray-900 truncate">{user?.full_name || "Employee"}</p>
                <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                {user?.role && (
                  <p className="text-xs text-primary font-medium mt-1">{user.role}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  navigate("/profile")
                }}
                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false)
                  navigate("/settings")
                }}
                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
