import React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { AxiosResponse } from "axios"
import { Room, RoomEvent } from "livekit-client"

const mockRooms: Array<{
  room: Room
  connect: ReturnType<typeof vi.fn>
}> = []

vi.mock("livekit-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("livekit-client")>()
  class TestRoom extends actual.Room {
    connectSpy = vi.fn().mockResolvedValue(undefined)
    disconnect = vi.fn().mockResolvedValue(undefined)
    constructor(...args: ConstructorParameters<typeof actual.Room>) {
      super(...args)
      this.connect = this.connectSpy as unknown as typeof this.connect
      mockRooms.push({ room: this, connect: this.connectSpy })
    }
  }
  return {
    ...actual,
    Room: TestRoom,
  }
})

import authReducer, { AuthState, login, logout } from "@/redux/authSlice"
import LoginPage from "@/pages/LoginPage"
import AdminDashboardPage from "@/pages/AdminDashboardPage"
import AuditLogsPage from "@/pages/AuditLogsPage"
import FilesPage from "@/pages/FilesPage"
import MeetingsPage from "@/pages/MeetingsPage"
import MeetingLobbyPage from "@/pages/MeetingLobbyPage"
import MeetingRoomPage from "@/pages/MeetingRoomPage"
import InvitationsPage from "@/pages/InvitationsPage"
import NotificationsPage from "@/pages/NotificationsPage"
import AppHeader from "@/components/AppHeader"
import AppSidebar from "@/components/AppSidebar"
import FileUpload from "@/components/FileUpload"
import NotificationBadge from "@/components/NotificationBadge"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { DataTable } from "@/components/ui/data-table"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { SearchInput } from "@/components/ui/search-input"
import { StatusBadge } from "@/components/ui/status-badge"
import {
  ApiConfigurationError,
  apiClient,
  extractApiError,
  resolveBackendEndpoints,
} from "@/lib/api"
import { RealtimeProvider } from "@/lib/realtime"

function renderWithProviders(ui: React.ReactElement, preloadedAuth?: AuthState) {
  const testStore = configureStore({
    reducer: { auth: authReducer },
    preloadedState: preloadedAuth ? { auth: preloadedAuth } : undefined,
  })
  return {
    store: testStore,
    ...render(
      <Provider store={testStore}>
        <MemoryRouter>{ui}</MemoryRouter>
      </Provider>
    ),
  }
}

function mockAxiosResponse<T>(data: T): AxiosResponse<T> {
  return {
    data,
    status: 200,
    statusText: "OK",
    headers: {},
    config: {} as AxiosResponse["config"],
  }
}

describe("Frontend Core Modules", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
    mockRooms.length = 0
  })

  it("authSlice login and logout persist token cleanly", () => {
    let state = authReducer(undefined, { type: "init" })
    state = authReducer(
      state,
      login({
        token: "jwt-123",
        user: { id: 1, full_name: "Test User", email: "t@harvik.space", role: "EMPLOYEE", is_active: true },
      })
    )
    expect(state.isAuthenticated).toBe(true)
    expect(localStorage.getItem("access_token")).toBe("jwt-123")

    state = authReducer(state, logout())
    expect(state.isAuthenticated).toBe(false)
    expect(state.token).toBeNull()
    expect(localStorage.getItem("access_token")).toBeNull()
  })

  it("LoginPage renders and submits x-www-form-urlencoded credentials", async () => {
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockResolvedValueOnce(mockAxiosResponse({ access_token: "tok-abc", token_type: "bearer" }))
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValueOnce(
      mockAxiosResponse({
        id: 1,
        full_name: "Alice",
        email: "alice@harvik.space",
        role: "EMPLOYEE",
        is_active: true,
      })
    )

    const { store } = renderWithProviders(<LoginPage />)
    fireEvent.change(screen.getByLabelText(/Company Email/i), { target: { value: "alice@harvik.space" } })
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: "AlicePass123!" } })
    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }))

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1)
      expect(getSpy).toHaveBeenCalledWith("/api/user/profile", expect.any(Object))
      expect(store.getState().auth.isAuthenticated).toBe(true)
    })
  })

  it("LoginPage displays error alert on failed authentication", async () => {
    vi.spyOn(apiClient, "post").mockRejectedValueOnce(new Error("401"))
    renderWithProviders(<LoginPage />)

    fireEvent.change(screen.getByLabelText(/Company Email/i), { target: { value: "bad@harvik.space" } })
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: "wrong" } })
    fireEvent.click(screen.getByRole("button", { name: /Sign In/i }))

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Invalid email or password/i)
    })
  })

  it("FileUpload rejects disallowed file extensions client-side", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValueOnce(mockAxiosResponse([]))
    renderWithProviders(<FileUpload conversationId={1} />)

    const input = document.querySelector("#file-input") as HTMLInputElement
    const badFile = new File(["MZ"], "evil.exe", { type: "application/octet-stream" })
    fireEvent.change(input, { target: { files: [badFile] } })

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/not allowed/i)
    })
  })

  it("NotificationBadge fetches and renders unread count", async () => {
    localStorage.setItem("access_token", "tok")
    vi.spyOn(apiClient, "get").mockResolvedValueOnce(mockAxiosResponse({ unread_count: 5 }))

    renderWithProviders(<NotificationBadge />)

    await waitFor(() => {
      expect(screen.getByText("5")).toBeInTheDocument()
    })
  })

  it("AdminDashboardPage displays usage metrics, LiveKit/DB/Redis health, and audit rows", async () => {
    vi.spyOn(apiClient, "get")
      .mockResolvedValueOnce(
        mockAxiosResponse({
          total_users: 12,
          active_users: 11,
          total_meetings: 4,
          active_meetings: 1,
          total_conversations: 3,
          total_messages: 42,
          total_files: 2,
          database_status: "healthy",
          redis_status: "healthy",
          livekit_status: "healthy",
        })
      )
      .mockResolvedValueOnce(
        mockAxiosResponse([
          {
            id: 1,
            actor_id: 1,
            action: "create_user",
            target_type: "user",
            target_id: 2,
            details: "Created employee",
            ip_address: "127.0.0.1",
            created_at: new Date().toISOString(),
          },
        ])
      )

    renderWithProviders(<AdminDashboardPage />)

    await waitFor(() => {
      expect(screen.getByText("Admin Dashboard")).toBeInTheDocument()
      expect(screen.getByText("11 / 12")).toBeInTheDocument()
      expect(screen.getByText("LiveKit Media SFU")).toBeInTheDocument()
      expect(screen.getByText("create_user")).toBeInTheDocument()
    })
  })

  it("MeetingsPage renders empty state and filters meetings", async () => {
    vi.spyOn(apiClient, "get")
      .mockResolvedValueOnce(
        mockAxiosResponse([
          {
            id: 10,
            title: "Architecture Sync",
            description: "Design review",
            room_name: "harvik_meeting_10",
            created_by: 1,
            scheduled_start: null,
            scheduled_end: null,
            timezone_name: "UTC",
            status: "active",
            is_recording: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ])
      )
      .mockResolvedValueOnce(mockAxiosResponse([]))

    renderWithProviders(<MeetingsPage />, {
      isAuthenticated: true,
      token: "tok",
      user: { id: 1, full_name: "Alice", email: "alice@harvik.space", role: "EMPLOYEE", is_active: true },
    })

    await waitFor(() => {
      expect(screen.getByText("Architecture Sync")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "cancelled" }))
    expect(screen.getByText(/No meetings found/i)).toBeInTheDocument()
  })

  it("MeetingLobbyPage displays authorization error when meeting access is denied", async () => {
    vi.spyOn(apiClient, "get").mockRejectedValueOnce(new Error("403"))
    vi.spyOn(apiClient, "post").mockRejectedValueOnce(new Error("403"))

    renderWithProviders(<MeetingLobbyPage />, {
      isAuthenticated: true,
      token: "tok",
      user: { id: 2, full_name: "Bob", email: "bob@harvik.space", role: "EMPLOYEE", is_active: true },
    })

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument()
    })
  })

  it("InvitationsPage allows accepting a pending invitation", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValueOnce(
      mockAxiosResponse([
        {
          id: 5,
          meeting_id: 10,
          inviter_id: 1,
          invitee_id: 2,
          status: "pending",
          responded_at: null,
          created_at: new Date().toISOString(),
          inviter: { id: 1, full_name: "Alice", email: "alice@harvik.space" },
          meeting: {
            id: 10,
            title: "Sprint Planning",
            room_name: "harvik_meeting_10",
            status: "scheduled",
            scheduled_start: null,
          },
        },
      ])
    )
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce(
      mockAxiosResponse({
        id: 5,
        meeting_id: 10,
        inviter_id: 1,
        invitee_id: 2,
        status: "accepted",
        responded_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        inviter: { id: 1, full_name: "Alice", email: "alice@harvik.space" },
        meeting: {
          id: 10,
          title: "Sprint Planning",
          room_name: "harvik_meeting_10",
          status: "scheduled",
          scheduled_start: null,
        },
      })
    )

    renderWithProviders(<InvitationsPage />)

    await waitFor(() => {
      expect(screen.getByText("Sprint Planning")).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole("button", { name: "Accept" }))

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/api/invitations/5/respond", { action: "accept" })
      expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument()
    })
  })

  it("NotificationsPage marks all read and dispatches sync event", async () => {
    const dispatchSpy = vi.spyOn(window, "dispatchEvent")
    vi.spyOn(apiClient, "get").mockResolvedValueOnce(
      mockAxiosResponse([
        {
          id: 1,
          user_id: 2,
          type: "message",
          title: "New message from Alice",
          content: "Hello",
          is_read: false,
          read_at: null,
          related_entity_type: "conversation",
          related_entity_id: 3,
          created_at: new Date().toISOString(),
        },
      ])
    )
    vi.spyOn(apiClient, "post").mockResolvedValueOnce(mockAxiosResponse({ marked_read: 1 }))

    renderWithProviders(<NotificationsPage />)

    await waitFor(() => {
      expect(screen.getByText("New message from Alice")).toBeInTheDocument()
    })
    fireEvent.click(screen.getByRole("button", { name: /Mark all as read/i }))

    await waitFor(() => {
      expect(screen.getByText("0 unread")).toBeInTheDocument()
      expect(dispatchSpy).toHaveBeenCalled()
    })
  })

  it("ConfirmDialog renders accessible modal and handles Escape and Confirm", () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    renderWithProviders(
      <ConfirmDialog
        open={true}
        title="End Meeting"
        description="Disconnect everyone?"
        confirmLabel="Confirm End"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    )

    expect(screen.getByRole("dialog")).toBeInTheDocument()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(onCancel).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "Confirm End" }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it("RealtimeProvider updates NotificationBadge on WS notification and stops reconnecting on 1008", async () => {
    localStorage.setItem("access_token", "tok-live")
    const createdSockets: Array<{
      url: string
      onopen: (() => void) | null
      onmessage: ((ev: { data: string }) => void) | null
      onclose: ((ev: { code: number }) => void) | null
      close: () => void
    }> = []

    class MockWebSocket {
      static OPEN = 1
      readyState = 1
      url: string
      onopen: (() => void) | null = null
      onmessage: ((ev: { data: string }) => void) | null = null
      onclose: ((ev: { code: number }) => void) | null = null
      constructor(url: string) {
        this.url = url
        createdSockets.push(this)
      }
      send() {}
      close() {}
    }

    vi.stubGlobal("WebSocket", MockWebSocket)
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockResolvedValue(mockAxiosResponse({ ticket: "tkt-1", expires_in: 30 }))
    const getSpy = vi.spyOn(apiClient, "get").mockImplementation((url: string) => {
      if (url === "/api/notifications/unread-count") {
        return Promise.resolve(mockAxiosResponse({ unread_count: 1 }))
      }
      return Promise.reject(new Error("401"))
    })

    const { store } = renderWithProviders(
      <RealtimeProvider>
        <NotificationBadge />
      </RealtimeProvider>,
      {
        isAuthenticated: true,
        token: "tok-live",
        user: { id: 2, full_name: "Bob", email: "bob@harvik.space", role: "EMPLOYEE", is_active: true },
      }
    )

    await waitFor(() => {
      expect(createdSockets.length).toBe(1)
    })

    const activeSocket = createdSockets[0]
    expect(activeSocket).toBeDefined()
    if (!activeSocket) return

    expect(activeSocket.url).toContain("?ticket=tkt-1")
    expect(activeSocket.url).not.toContain("tok-live")

    await act(async () => {
      activeSocket.onopen?.()
      activeSocket.onmessage?.({
        data: JSON.stringify({ event: "notification", id: 99, title: "Meeting Invite" }),
      })
    })

    await waitFor(() => {
      expect(screen.getByText("2")).toBeInTheDocument()
    })

    // Closing with 1008 revokes session instead of looping reconnects
    await act(async () => {
      activeSocket.onclose?.({ code: 1008 })
    })
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith("/api/user/profile")
      expect(store.getState().auth.isAuthenticated).toBe(false)
    })
    expect(postSpy).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it("MeetingsPage allows creator to edit a meeting and view participant roster", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockImplementation((url: string) => {
      if (url === "/api/meetings") {
        return Promise.resolve(
          mockAxiosResponse([
            {
              id: 21,
              title: "Weekly Ops",
              description: "Ops status",
              room_name: "harvik_meeting_21",
              created_by: 1,
              scheduled_start: null,
              scheduled_end: null,
              timezone_name: "UTC",
              status: "scheduled",
              is_recording: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ])
        )
      }
      if (url.startsWith("/api/users/directory")) {
        return Promise.resolve(
          mockAxiosResponse([{ id: 2, full_name: "Bob Employee", email: "bob@harvik.space" }])
        )
      }
      if (url === "/api/meetings/21/participants") {
        return Promise.resolve(
          mockAxiosResponse([
            {
              id: 1,
              meeting_id: 21,
              user_id: 1,
              full_name: "Alice Host",
              email: "alice@harvik.space",
              joined_at: null,
              left_at: null,
              is_host: true,
            },
          ])
        )
      }
      if (url === "/api/invitations/meeting/21") {
        return Promise.resolve(mockAxiosResponse([]))
      }
      return Promise.resolve(mockAxiosResponse([]))
    })

    const putSpy = vi.spyOn(apiClient, "put").mockResolvedValueOnce(
      mockAxiosResponse({
        id: 21,
        title: "Weekly Ops Updated",
        description: "Ops status",
        room_name: "harvik_meeting_21",
        created_by: 1,
        scheduled_start: null,
        scheduled_end: null,
        timezone_name: "America/New_York",
        status: "scheduled",
        is_recording: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    )

    renderWithProviders(<MeetingsPage />, {
      isAuthenticated: true,
      token: "tok",
      user: { id: 1, full_name: "Alice Host", email: "alice@harvik.space", role: "EMPLOYEE", is_active: true },
    })

    await waitFor(() => {
      expect(screen.getByText("Weekly Ops")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "Edit" }))
    fireEvent.change(screen.getByLabelText("Meeting Title"), {
      target: { value: "Weekly Ops Updated" },
    })
    fireEvent.change(screen.getByLabelText("Timezone (IANA)"), {
      target: { value: "America/New_York" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }))

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(
        "/api/meetings/21",
        expect.objectContaining({
          title: "Weekly Ops Updated",
          timezone_name: "America/New_York",
        })
      )
      expect(screen.getByText("Weekly Ops Updated")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "Participants" }))
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith("/api/meetings/21/participants")
      expect(screen.getByText(/Alice Host/)).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Add Participant" })).toBeInTheDocument()
    })
  })

  it("MeetingRoomPage fetches a fresh token instead of reusing location state when Rejoin is clicked", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue(
      mockAxiosResponse({
        id: 10,
        title: "Fresh Token Sync",
        description: null,
        room_name: "harvik_meeting_10",
        created_by: 1,
        scheduled_start: null,
        scheduled_end: null,
        timezone_name: "UTC",
        status: "active",
        is_recording: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    )
    const postSpy = vi.spyOn(apiClient, "post").mockImplementation((url: string) => {
      if (url === "/api/meetings/token") {
        return Promise.resolve(
          mockAxiosResponse({
            token: "refreshed-lk-jwt",
            room_name: "harvik_meeting_10",
            livekit_url: "ws://localhost:7880",
            is_host: true,
          })
        )
      }
      return Promise.resolve(mockAxiosResponse({}))
    })

    const testStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          isAuthenticated: true,
          token: "tok",
          user: { id: 1, full_name: "Alice Host", email: "alice@harvik.space", role: "EMPLOYEE", is_active: true },
        },
      },
    })

    render(
      <Provider store={testStore}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: "/meetings/10",
              state: {
                token: "initial-lk-jwt",
                roomName: "harvik_meeting_10",
                livekitUrl: "ws://localhost:7880",
                isHost: true,
                meetingTitle: "Fresh Token Sync",
                participantName: "Alice Host",
                cameraEnabled: false,
                microphoneEnabled: false,
              },
            },
          ]}
        >
          <Routes>
            <Route path="/meetings/:meetingId" element={<MeetingRoomPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    )

    await waitFor(() => {
      expect(mockRooms.length).toBeGreaterThanOrEqual(1)
    })
    const initialEntry = mockRooms[mockRooms.length - 1]
    expect(initialEntry).toBeDefined()
    if (!initialEntry) return

    await waitFor(() => {
      expect(initialEntry.connect).toHaveBeenCalledWith("ws://localhost:7880", "initial-lk-jwt")
    })

    await act(async () => {
      initialEntry.room.emit(RoomEvent.Disconnected)
    })

    const rejoinBtn = await screen.findByRole("button", { name: "Rejoin" })
    fireEvent.click(rejoinBtn)

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/meetings/token",
        expect.objectContaining({ meeting_id: 10 })
      )
      const latestEntry = mockRooms[mockRooms.length - 1]
      expect(latestEntry?.connect).toHaveBeenCalledWith("ws://localhost:7880", "refreshed-lk-jwt")
    })
  })

  it("resolveBackendEndpoints enforces HTTPS/WSS and clear missing-config errors in production", () => {
    const missing = resolveBackendEndpoints({ apiUrl: "", wsUrl: "", isProd: true })
    expect(missing.apiBaseUrl).toBeNull()
    expect(missing.wsBaseUrl).toBeNull()
    expect(missing.error).toMatch(/VITE_API_URL/i)

    const httpProd = resolveBackendEndpoints({
      apiUrl: "http://api.harvik.example.com",
      wsUrl: "",
      isProd: true,
    })
    expect(httpProd.error).toMatch(/HTTPS/i)

    const loopbackProd = resolveBackendEndpoints({
      apiUrl: "https://localhost:8000",
      wsUrl: "",
      isProd: true,
    })
    expect(loopbackProd.error).toMatch(/loopback/i)

    const derived = resolveBackendEndpoints({
      apiUrl: "https://api.harvik.example.com/api/",
      wsUrl: "",
      isProd: true,
    })
    expect(derived.error).toBeNull()
    expect(derived.apiBaseUrl).toBe("https://api.harvik.example.com")
    expect(derived.wsBaseUrl).toBe("wss://api.harvik.example.com")

    const insecureWs = resolveBackendEndpoints({
      apiUrl: "https://api.harvik.example.com",
      wsUrl: "ws://ws.harvik.example.com",
      isProd: true,
    })
    expect(insecureWs.error).toMatch(/WSS/i)

    const explicitWss = resolveBackendEndpoints({
      apiUrl: "https://api.harvik.example.com",
      wsUrl: "wss://ws.harvik.example.com/ws/",
      isProd: true,
    })
    expect(explicitWss.error).toBeNull()
    expect(explicitWss.wsBaseUrl).toBe("wss://ws.harvik.example.com")

    const proxyProd = resolveBackendEndpoints({
      apiUrl: "",
      wsUrl: "",
      isProd: true,
      sameOriginProxy: true,
      windowProtocol: "https:",
      windowHost: "meet.harvik.example.com",
    })
    expect(proxyProd.error).toBeNull()
    expect(proxyProd.apiBaseUrl).toBe("")
    expect(proxyProd.wsBaseUrl).toBe("wss://meet.harvik.example.com")

    expect(extractApiError(new ApiConfigurationError("Missing VITE_API_URL"))).toBe(
      "Missing VITE_API_URL"
    )
  })

  it("AppSidebar enforces admin visibility and collapse callback", () => {
    const onToggle = vi.fn()
    const { rerender } = renderWithProviders(
      <AppSidebar
        user={{ id: 2, full_name: "Bob", email: "bob@harvik.space", role: "EMPLOYEE", is_active: true }}
        onToggleCollapse={onToggle}
      />
    )
    expect(screen.getByText("Dashboard")).toBeInTheDocument()
    expect(screen.getByText("Files")).toBeInTheDocument()
    expect(screen.queryByText("User Management")).not.toBeInTheDocument()
    expect(screen.queryByText("Audit Logs")).not.toBeInTheDocument()

    rerender(
      <Provider
        store={configureStore({
          reducer: { auth: authReducer },
        })}
      >
        <MemoryRouter>
          <AppSidebar
            user={{ id: 1, full_name: "Admin", email: "admin@harvik.space", role: "ADMIN", is_active: true }}
            onToggleCollapse={onToggle}
          />
        </MemoryRouter>
      </Provider>
    )
    expect(screen.getByText("User Management")).toBeInTheDocument()
    expect(screen.getByText("Audit Logs")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it("AppHeader performs global workspace search and handles user menu sign out", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url: string) => {
      if (url === "/api/notifications/unread-count") {
        return Promise.resolve(mockAxiosResponse({ unread_count: 0 }))
      }
      if (url.startsWith("/api/meetings")) {
        return Promise.resolve(
          mockAxiosResponse([
            {
              id: 5,
              title: "Architecture Sync",
              description: null,
              room_name: "harvik_meeting_5",
              created_by: 1,
              scheduled_start: null,
              scheduled_end: null,
              timezone_name: "UTC",
              status: "scheduled",
              is_recording: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ])
        )
      }
      return Promise.resolve(mockAxiosResponse([]))
    })
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue(mockAxiosResponse({}))
    const onLogout = vi.fn()

    renderWithProviders(
      <AppHeader
        user={{ id: 1, full_name: "Alice User", email: "alice@harvik.space", role: "EMPLOYEE", is_active: true }}
        onLogout={onLogout}
      />
    )

    const searchInput = screen.getByPlaceholderText(/Search meetings, chats, or people/i)
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: "Architecture" } })

    await waitFor(() => {
      expect(screen.getByText("Architecture Sync")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "Open user menu" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign Out" }))

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/logout")
      expect(onLogout).toHaveBeenCalledTimes(1)
    })
  })

  it("FilesPage loads, filters, and deletes shared files cleanly", async () => {
    vi.spyOn(apiClient, "get").mockImplementation((url: string) => {
      if (url.startsWith("/api/files")) {
        return Promise.resolve(
          mockAxiosResponse([
            {
              id: 11,
              uploader_id: 1,
              conversation_id: 4,
              meeting_id: null,
              original_filename: "q4-roadmap.pdf",
              file_size: 2048,
              mime_type: "application/pdf",
              created_at: new Date().toISOString(),
            },
          ])
        )
      }
      return Promise.resolve(mockAxiosResponse([]))
    })
    const deleteSpy = vi.spyOn(apiClient, "delete").mockResolvedValue(mockAxiosResponse({}))

    renderWithProviders(<FilesPage />)
    await waitFor(() => {
      expect(screen.getByText("q4-roadmap.pdf")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText(/Search filenames or MIME type/i), {
      target: { value: "missing-doc" },
    })
    expect(screen.getByText("No files found")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }))
    expect(screen.getByText("q4-roadmap.pdf")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Delete" }))
    const dialog = screen.getByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }))

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("/api/files/11")
      expect(screen.queryByText("q4-roadmap.pdf")).not.toBeInTheDocument()
    })
  })

  it("AuditLogsPage renders and filters administrative audit records", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue(
      mockAxiosResponse([
        {
          id: 1,
          actor_id: 1,
          action: "create_user",
          target_type: "user",
          target_id: 9,
          details: "Created employee record",
          ip_address: "10.0.0.5",
          created_at: new Date().toISOString(),
        },
        {
          id: 2,
          actor_id: 1,
          action: "login_failed",
          target_type: "user",
          target_id: 2,
          details: "Invalid password attempt",
          ip_address: "10.0.0.9",
          created_at: new Date().toISOString(),
        },
      ])
    )

    renderWithProviders(<AuditLogsPage />)
    await waitFor(() => {
      const table = screen.getByRole("table")
      expect(within(table).getByText("create_user")).toBeInTheDocument()
      expect(within(table).getByText("login_failed")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText("Filter event:"), {
      target: { value: "login_failed" },
    })
    const table = screen.getByRole("table")
    expect(within(table).queryByText("create_user")).not.toBeInTheDocument()
    expect(within(table).getByText("login_failed")).toBeInTheDocument()
  })

  it("Shared UI primitives render data, status, search, empty, and error states", () => {
    const onRetry = vi.fn()
    const onChange = vi.fn()
    render(
      <div>
        <StatusBadge status="active" showDot />
        <SearchInput value="sync" onChange={onChange} placeholder="Search..." />
        <EmptyState title="Nothing here" description="Try again later" />
        <ErrorState message="Server offline" onRetry={onRetry} />
        <DataTable
          data={[{ id: 1, name: "Item Alpha" }]}
          getRowKey={(item: { id: number; name: string }) => item.id}
          columns={[{ key: "name", header: "Name", render: (item: { id: number; name: string }) => <span>{item.name}</span> }]}
        />
      </div>
    )
    expect(screen.getByText("active")).toBeInTheDocument()
    expect(screen.getByText("Nothing here")).toBeInTheDocument()
    expect(screen.getByText("Item Alpha")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }))
    expect(onChange).toHaveBeenCalledWith("")

    fireEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})


