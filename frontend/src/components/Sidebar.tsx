import React from "react"
import { NavLink } from "react-router-dom"
import { UserProfile } from "@/lib/api"

interface SidebarProps {
  user?: UserProfile | null
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

const navItems = [
  { path: "/dashboard", label: "Dashboard", icon: "🏠" },
  { path: "/meetings", label: "Meetings", icon: "📹" },
  { path: "/chat", label: "Team Chat", icon: "💬" },
  { path: "/invitations", label: "Invitations", icon: "📨" },
  { path: "/notifications", label: "Notifications", icon: "🔔" },
  { path: "/profile", label: "Profile", icon: "👤" },
  { path: "/settings", label: "Settings", icon: "⚙️" },
]

const adminItems = [
  { path: "/admin", label: "Admin Overview", icon: "🛡️" },
  { path: "/user-management", label: "User Management", icon: "👥" },
]

export const Sidebar: React.FC<SidebarProps> = ({ user, mobileOpen = false, onCloseMobile }) => {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
      isActive
        ? "bg-primary text-white"
        : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
    }`

  const navContent = (
    <>
      <div className="mb-6 p-3 bg-white rounded-lg border border-gray-200">
        <div className="text-sm font-bold text-gray-900">Harvik Technologies</div>
        <p className="text-xs text-gray-500 mt-0.5">Workplace Platform</p>
      </div>

      <nav aria-label="Main navigation" className="space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            className={linkClass}
          >
            <span className="mr-3" aria-hidden="true">{item.icon}</span>
            {item.label}
          </NavLink>
        ))}

        {user?.role === "ADMIN" && (
          <div className="pt-4 mt-4 border-t border-gray-200 space-y-1">
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">
              Administration
            </p>
            {adminItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={onCloseMobile}
                className={linkClass}
              >
                <span className="mr-3" aria-hidden="true">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        )}
      </nav>
    </>
  )

  return (
    <>
      <aside className="hidden md:flex md:w-64 flex-col border-r border-gray-200 bg-gray-50 p-4 shrink-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] bg-gray-50 border-r border-gray-200 p-4 flex flex-col overflow-y-auto">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-md text-gray-600 hover:bg-gray-200"
              >
                ✕
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      )}
    </>
  )
}

export default Sidebar
