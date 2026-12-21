import React from "react"
import { NavLink } from "react-router-dom"
import {
  Bell,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Mail,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  User,
  Users,
  Video,
  X,
} from "lucide-react"
import { UserProfile } from "@/lib/api"
import { cn } from "@/lib/utils"

interface AppSidebarProps {
  user?: UserProfile | null
  collapsed?: boolean
  onToggleCollapse?: () => void
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

interface NavItem {
  path: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

const workspaceItems: NavItem[] = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/meetings", label: "Meetings", icon: Video },
  { path: "/chat", label: "Team Chat", icon: MessageSquare },
  { path: "/invitations", label: "Invitations", icon: Mail },
  { path: "/notifications", label: "Notifications", icon: Bell },
  { path: "/files", label: "Files", icon: FolderOpen },
]

const adminItems: NavItem[] = [
  { path: "/user-management", label: "User Management", icon: Users },
  { path: "/audit-logs", label: "Audit Logs", icon: FileText },
  { path: "/admin", label: "Admin Overview", icon: Shield },
]

const accountItems: NavItem[] = [
  { path: "/profile", label: "Profile", icon: User },
  { path: "/settings", label: "Settings", icon: Settings },
]

export function AppSidebar({
  user,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}: AppSidebarProps) {
  const renderSection = (items: NavItem[], sectionTitle?: string, isCollapsed = false) => (
    <div className="space-y-1">
      {sectionTitle && !isCollapsed && (
        <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {sectionTitle}
        </p>
      )}
      {sectionTitle && isCollapsed && <div className="my-2 border-t border-slate-200" />}
      {items.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            title={isCollapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                "flex items-center rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isCollapsed ? "justify-center" : "gap-2.5",
                isActive
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive ? "text-blue-600" : "text-slate-400"
                  )}
                />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </>
            )}
          </NavLink>
        )
      })}
    </div>
  )

  const brandBlock = (isCollapsed: boolean) => (
    <div
      className={cn(
        "flex items-center justify-between border-b border-slate-200 px-3 py-3.5",
        isCollapsed && "justify-center px-2"
      )}
    >
      <div className={cn("flex items-center gap-2.5 min-w-0", isCollapsed && "justify-center")}>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white shadow-xs">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M6 5v14M18 5v14M6 12h12" />
          </svg>
        </div>
        {!isCollapsed && (
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-slate-900 truncate">
              harvik_space
            </div>
            <div className="text-[11px] text-slate-500 truncate">Harvik Technologies</div>
          </div>
        )}
      </div>

      {onToggleCollapse && !isCollapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )

  return (
    <>
      <aside
        className={cn(
          "hidden md:flex flex-col border-r border-slate-200 bg-white shrink-0 transition-[width] duration-150",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        {brandBlock(collapsed)}

        {collapsed && onToggleCollapse && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {renderSection(workspaceItems, undefined, collapsed)}
          {user?.role === "ADMIN" && renderSection(adminItems, "Administration", collapsed)}
          <div className="pt-2 border-t border-slate-100">
            {renderSection(accountItems, "Account", collapsed)}
          </div>
        </nav>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col overflow-y-auto shadow-overlay">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-white">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    className="h-4 w-4"
                    aria-hidden="true"
                  >
                    <path d="M6 5v14M18 5v14M6 12h12" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">harvik_space</div>
                  <div className="text-[11px] text-slate-500">Harvik Technologies</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 px-3 py-4 space-y-4">
              {renderSection(workspaceItems)}
              {user?.role === "ADMIN" && renderSection(adminItems, "Administration")}
              <div className="pt-2 border-t border-slate-100">
                {renderSection(accountItems, "Account")}
              </div>
            </nav>
          </aside>
        </div>
      )}
    </>
  )
}

export default AppSidebar
