import React from "react"
import { NavLink, useLocation } from "react-router-dom"

interface SidebarProps {
  user?: { fullName: string; email: string; role: string }
}

export const Sidebar: React.FC<SidebarProps> = ({ user }) => {
  const location = useLocation()

  const navItems = [
    { path: "/dashboard", label: "Dashboard", icon: "🏠" },
    { path: "/meetings", label: "Meetings", icon: "📹" },
    { path: "/chat", label: "Chat", icon: "💬" },
    { path: "/profile", label: "Profile", icon: "👤" },
    { path: "/settings", label: "Settings", icon: "⚙️" },
  ]

  const adminItems = [
    { path: "/user-management", label: "User Management", icon: "👥" },
  ]

  const isActive = (path: string) => location.pathname === path

  return (
    <aside className="hidden md:flex md:w-64 flex-col border-r border-gray-200 bg-gray-50 p-4">
      <div className="mb-8 p-4 bg-white rounded-lg shadow-sm">
        <h1 className="text-lg font-bold text-gray-900">harvik_space</h1>
        <p className="text-xs text-gray-500 mt-1">Workplace Communication</p>
      </div>

      <nav className="space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                isActive
                  ? "bg-primary text-white"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              }`
            }
          >
            <span className="mr-3">{item.icon}</span>
            {item.label}
          </NavLink>
        ))}

        {user?.role === "ADMIN" && (
          <div className="pt-4 border-t border-gray-200 space-y-1">
            {adminItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-primary text-white"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  }`
                }
              >
                <span className="mr-3">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
    </aside>
  )
}

export default Sidebar