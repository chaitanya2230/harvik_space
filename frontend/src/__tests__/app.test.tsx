import React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import { MemoryRouter } from "react-router-dom"
import { AxiosResponse } from "axios"

import authReducer, { AuthState, login, logout } from "@/redux/authSlice"
import LoginPage from "@/pages/LoginPage"
import AdminDashboardPage from "@/pages/AdminDashboardPage"
import MeetingsPage from "@/pages/MeetingsPage"
import MeetingLobbyPage from "@/pages/MeetingLobbyPage"
import InvitationsPage from "@/pages/InvitationsPage"
import NotificationsPage from "@/pages/NotificationsPage"
import FileUpload from "@/components/FileUpload"
import NotificationBadge from "@/components/NotificationBadge"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { apiClient } from "@/lib/api"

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
})
