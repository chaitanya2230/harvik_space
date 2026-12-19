import React, { useState } from "react"
import { useNavigate } from "react-router-dom"

interface HeaderProps {
  user?: { fullName: string; email: string; role: string }
  onLogout?: () => void
}

export const Header: React.FC<HeaderProps> = ({ user, onLogout }) => {
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = () => {
    localStorage.removeItem("access_token")
    if (onLogout) onLogout()
    navigate("/login")
  }

  return (
    <header className="sticky top-0 z-10 bg-white border-b border-gray-200">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold text-gray-900">harvik_space</h1>
        </div>

        <div className="flex items-center gap-4">
          <div
            className="relative"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
          >
            <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-full cursor-pointer hover:bg-gray-200">
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold">
                {user?.fullName?.charAt(0) || "U"}
              </div>
              <div className="text-sm font-medium text-gray-900 hidden sm:block">
                {user?.fullName || "User"}
              </div>
            </div>
          </div>

          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg py-2">
              <div className="px-4 py-2 border-b border-gray-100">
                <p className="text-sm font-medium text-gray-900">{user?.fullName}</p>
                <p className="text-xs text-gray-500">{user?.email}</p>
                <p className="text-xs text-primary font-medium mt-1">{user?.role}</p>
              </div>
              <button
                onClick={handleLogout}
                className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md"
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