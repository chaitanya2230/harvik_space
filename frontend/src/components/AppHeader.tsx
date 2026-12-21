import React, { useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import {
  ChevronDown,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  User as UserIcon,
  Users,
  Video,
} from "lucide-react"
import NotificationBadge from "@/components/NotificationBadge"
import { DropdownMenu, SearchInput, StatusBadge, UserAvatar } from "@/components/ui"
import {
  apiClient,
  ConversationItem,
  MeetingItem,
  UserDirectoryEntry,
  UserProfile,
} from "@/lib/api"
import { useOptionalRealtime } from "@/lib/realtime"

interface AppHeaderProps {
  user?: UserProfile | null
  onLogout?: () => void
  onToggleMobileNav?: () => void
}

interface GlobalSearchResult {
  id: string
  kind: "meeting" | "conversation" | "person"
  title: string
  subtitle: string
  onSelect: () => void
}

const ROUTE_TITLES: Array<{ prefix: string; title: string; section: string }> = [
  { prefix: "/dashboard", title: "Dashboard", section: "Workspace" },
  { prefix: "/meetings", title: "Meetings", section: "Workspace" },
  { prefix: "/chat", title: "Team Chat", section: "Workspace" },
  { prefix: "/invitations", title: "Invitations", section: "Workspace" },
  { prefix: "/notifications", title: "Notifications", section: "Workspace" },
  { prefix: "/files", title: "Files", section: "Workspace" },
  { prefix: "/user-management", title: "User Management", section: "Administration" },
  { prefix: "/audit-logs", title: "Audit Logs", section: "Administration" },
  { prefix: "/admin", title: "Admin Overview", section: "Administration" },
  { prefix: "/profile", title: "Profile", section: "Account" },
  { prefix: "/settings", title: "Settings", section: "Account" },
]

export const AppHeader: React.FC<AppHeaderProps> = ({
  user,
  onLogout,
  onToggleMobileNav,
}) => {
  const navigate = useNavigate()
  const location = useLocation()
  const realtime = useOptionalRealtime()

  const [query, setQuery] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<GlobalSearchResult[]>([])
  const searchBoxRef = useRef<HTMLDivElement>(null)

  const routeMeta = useMemo(() => {
    const match = ROUTE_TITLES.find((r) => location.pathname.startsWith(r.prefix))
    return match ?? { title: "Workspace", section: "harvik_space" }
  }, [location.pathname])

  useEffect(() => {
    if (!searchOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false)
      }
    }
    window.addEventListener("mousedown", handleOutside)
    return () => window.removeEventListener("mousedown", handleOutside)
  }, [searchOpen])

  useEffect(() => {
    const trimmed = query.trim().toLowerCase()
    if (!trimmed) {
      setResults([])
      return
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      setSearching(true)
      try {
        const [mRes, cRes, dRes] = await Promise.all([
          apiClient.get<MeetingItem[]>("/api/meetings?limit=25"),
          apiClient.get<ConversationItem[]>("/api/conversations?limit=25"),
          apiClient.get<UserDirectoryEntry[]>(`/api/users/directory?q=${encodeURIComponent(trimmed)}&limit=8`),
        ])
        if (cancelled) return

        const next: GlobalSearchResult[] = []
        mRes.data
          .filter((m) => m.title.toLowerCase().includes(trimmed))
          .slice(0, 4)
          .forEach((m) =>
            next.push({
              id: `meeting-${m.id}`,
              kind: "meeting",
              title: m.title,
              subtitle: `Meeting · ${m.status}`,
              onSelect: () => {
                setSearchOpen(false)
                setQuery("")
                navigate(
                  m.status === "scheduled" || m.status === "active"
                    ? `/meetings/${m.id}/lobby`
                    : "/meetings"
                )
              },
            })
          )

        cRes.data
          .filter((c) => {
            const label =
              c.name ||
              c.participants
                .filter((p) => p.id !== user?.id)
                .map((p) => p.full_name)
                .join(", ")
            return label.toLowerCase().includes(trimmed)
          })
          .slice(0, 4)
          .forEach((c) => {
            const label =
              c.name ||
              c.participants
                .filter((p) => p.id !== user?.id)
                .map((p) => p.full_name)
                .join(", ") ||
              "Conversation"
            next.push({
              id: `conv-${c.id}`,
              kind: "conversation",
              title: label,
              subtitle: c.is_group ? "Group chat" : "Direct message",
              onSelect: () => {
                setSearchOpen(false)
                setQuery("")
                navigate(`/chat?conv=${c.id}`)
              },
            })
          })

        dRes.data
          .filter((u) => u.id !== user?.id)
          .slice(0, 4)
          .forEach((u) =>
            next.push({
              id: `person-${u.id}`,
              kind: "person",
              title: u.full_name,
              subtitle: u.email,
              onSelect: async () => {
                setSearchOpen(false)
                setQuery("")
                try {
                  const created = await apiClient.post<ConversationItem>("/api/conversations", {
                    is_group: false,
                    participant_ids: [u.id],
                  })
                  navigate(`/chat?conv=${created.data.id}`)
                } catch {
                  navigate("/chat")
                }
              },
            })
          )

        setResults(next)
      } catch {
        if (!cancelled) setResults([])
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 220)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [query, navigate, user?.id])

  const handleLogout = async () => {
    try {
      await apiClient.post("/logout")
    } catch {
      // Best-effort server revocation
    }
    if (onLogout) onLogout()
    navigate("/login")
  }

  return (
    <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6">
      <div className="h-full flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {onToggleMobileNav && (
            <button
              type="button"
              onClick={onToggleMobileNav}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <span>harvik_space</span>
              <span>/</span>
              <span>{routeMeta.section}</span>
            </div>
            <div className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {routeMeta.title}
            </div>
          </div>
        </div>

        <div ref={searchBoxRef} className="relative hidden lg:block w-80">
          <SearchInput
            value={query}
            onChange={(val) => {
              setQuery(val)
              setSearchOpen(Boolean(val.trim()))
            }}
            onFocus={() => {
              if (query.trim()) setSearchOpen(true)
            }}
            placeholder="Search meetings, chats, or people..."
            aria-label="Global workspace search"
          />

          {searchOpen && query.trim() && (
            <div className="absolute left-0 right-0 top-full mt-2 rounded-xl border border-slate-200 bg-white shadow-overlay z-40 overflow-hidden">
              {searching ? (
                <div className="px-4 py-3 text-xs text-slate-500">Searching workspace...</div>
              ) : results.length === 0 ? (
                <div className="px-4 py-3 text-xs text-slate-500">
                  No matches for &ldquo;{query.trim()}&rdquo;
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {results.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={item.onSelect}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2.5"
                      >
                        {item.kind === "meeting" ? (
                          <Video className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
                        ) : item.kind === "conversation" ? (
                          <MessageSquare className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                        ) : (
                          <Users className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-slate-900 truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-500 truncate">{item.subtitle}</p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {realtime && (
            <div className="hidden sm:block">
              <StatusBadge
                status={realtime.wsConnected ? "Live" : "Reconnecting"}
                tone={realtime.wsConnected ? "success" : "warning"}
                showDot
              />
            </div>
          )}

          <NotificationBadge />

          <DropdownMenu
            trigger={({ toggle }) => (
              <button
                type="button"
                aria-label="Open user menu"
                onClick={toggle}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <UserAvatar name={user?.full_name} size="sm" />
                <div className="hidden sm:block max-w-[130px]">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {user?.full_name || "Loading..."}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {user?.role || "Employee"}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" aria-hidden="true" />
              </button>
            )}
            header={
              <div>
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {user?.full_name || "Employee"}
                </p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                {user?.role && (
                  <div className="mt-1.5">
                    <StatusBadge status={user.role} />
                  </div>
                )}
              </div>
            }
            items={[
              {
                label: "Profile",
                icon: <UserIcon className="h-4 w-4" />,
                onClick: () => navigate("/profile"),
              },
              {
                label: "Settings",
                icon: <Settings className="h-4 w-4" />,
                onClick: () => navigate("/settings"),
              },
              {
                label: "Sign Out",
                icon: <LogOut className="h-4 w-4" />,
                onClick: handleLogout,
                destructive: true,
                dividerAbove: true,
              },
            ]}
          />
        </div>
      </div>
    </header>
  )
}

export default AppHeader
