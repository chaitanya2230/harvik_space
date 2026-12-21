/** Shared authenticated WebSocket provider for real-time chat and notification sync. */

import axios from "axios"
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { useDispatch, useSelector } from "react-redux"

import { apiClient, buildWsUrl, ChatMessageItem, runtimeApiConfigError } from "@/lib/api"
import { logout } from "@/redux/authSlice"
import { RootState } from "@/redux/store"

export interface RealtimeEvent {
  event?: string
  conversation_id?: number
  message?: ChatMessageItem
  id?: number
  type?: string
  title?: string
  content?: string | null
  is_read?: boolean
  related_entity_type?: string | null
  related_entity_id?: number | null
  created_at?: string | null
}

type RealtimeListener = (event: RealtimeEvent) => void

interface RealtimeContextValue {
  wsConnected: boolean
  unreadNotificationCount: number
  refreshUnreadCount: () => Promise<void>
  sendWsJson: (payload: Record<string, unknown>) => boolean
  subscribeEvents: (listener: RealtimeListener) => () => void
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null)

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch()
  const { token } = useSelector((state: RootState) => state.auth)

  const [wsConnected, setWsConnected] = useState(false)
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const subscribersRef = useRef<Set<RealtimeListener>>(new Set())
  const hasConnectedOnceRef = useRef(false)
  const wsNotifSeqRef = useRef(0)
  const seenNotificationIdsRef = useRef<Set<number>>(new Set())

  const refreshUnreadCount = useCallback(async () => {
    if (!localStorage.getItem("access_token")) {
      setUnreadNotificationCount(0)
      return
    }
    const seqAtStart = wsNotifSeqRef.current
    try {
      const response = await apiClient.get<{ unread_count: number }>(
        "/api/notifications/unread-count"
      )
      const bumpsDuringFetch = wsNotifSeqRef.current - seqAtStart
      setUnreadNotificationCount(response.data.unread_count + Math.max(0, bumpsDuringFetch))
    } catch {
      // Preserve last known count on transient failure
    }
  }, [])

  const sendWsJson = useCallback((payload: Record<string, unknown>): boolean => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload))
      return true
    }
    return false
  }, [])

  const subscribeEvents = useCallback((listener: RealtimeListener) => {
    subscribersRef.current.add(listener)
    return () => {
      subscribersRef.current.delete(listener)
    }
  }, [])

  useEffect(() => {
    const onNotificationsUpdated = () => {
      void refreshUnreadCount()
    }
    window.addEventListener("harvik:notifications-updated", onNotificationsUpdated)
    return () => {
      window.removeEventListener("harvik:notifications-updated", onNotificationsUpdated)
    }
  }, [refreshUnreadCount])

  useEffect(() => {
    if (!token || runtimeApiConfigError) {
      setWsConnected(false)
      setUnreadNotificationCount(0)
      seenNotificationIdsRef.current.clear()
      return
    }

    let cancelled = false
    let reconnectTimer: number | undefined

    const connectWs = async () => {
      if (cancelled || !localStorage.getItem("access_token")) return

      let ticket: string
      try {
        const res = await apiClient.post<{ ticket: string; expires_in: number }>(
          "/api/ws/ticket"
        )
        ticket = res.data.ticket
      } catch (err) {
        if (cancelled) return
        setWsConnected(false)
        if (
          axios.isAxiosError(err) &&
          (err.response?.status === 401 || err.response?.status === 403)
        ) {
          dispatch(logout())
          return
        }
        const isRateLimited = axios.isAxiosError(err) && err.response?.status === 429
        reconnectTimer = window.setTimeout(() => {
          void connectWs()
        }, isRateLimited ? 15000 : 3000)
        return
      }

      if (cancelled) return

      const ws = new WebSocket(buildWsUrl("/ws/chat", ticket))
      wsRef.current = ws

      ws.onopen = () => {
        if (cancelled) {
          ws.close()
          return
        }
        setWsConnected(true)
        if (hasConnectedOnceRef.current) {
          void refreshUnreadCount()
        }
        hasConnectedOnceRef.current = true
      }

      ws.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data as string) as RealtimeEvent
          if (!payload.event) return

          if (payload.event === "notification") {
            if (typeof payload.id === "number") {
              if (seenNotificationIdsRef.current.has(payload.id)) {
                return
              }
              if (seenNotificationIdsRef.current.size > 500) {
                seenNotificationIdsRef.current.clear()
              }
              seenNotificationIdsRef.current.add(payload.id)
            }
            wsNotifSeqRef.current += 1
            setUnreadNotificationCount((prev) => prev + 1)
          }

          subscribersRef.current.forEach((listener) => {
            try {
              listener(payload)
            } catch {
              // Isolate subscriber errors
            }
          })
        } catch {
          // Ignore invalid WS frames
        }
      }

      ws.onclose = (event) => {
        if (wsRef.current === ws) {
          wsRef.current = null
        }
        setWsConnected(false)
        if (cancelled) return

        // Stop reconnecting indefinitely when authentication or session was revoked
        if (event.code === 1008 || !localStorage.getItem("access_token")) {
          if (localStorage.getItem("access_token")) {
            apiClient.get("/api/user/profile").catch(() => {
              if (!cancelled) {
                dispatch(logout())
              }
            })
          }
          return
        }

        reconnectTimer = window.setTimeout(() => {
          void connectWs()
        }, 3000)
      }
    }

    void refreshUnreadCount()
    void connectWs()

    return () => {
      cancelled = true
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer)
      }
      wsRef.current?.close()
      wsRef.current = null
      setWsConnected(false)
    }
  }, [token, dispatch, refreshUnreadCount])

  return (
    <RealtimeContext.Provider
      value={{
        wsConnected,
        unreadNotificationCount,
        refreshUnreadCount,
        sendWsJson,
        subscribeEvents,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  )
}

export function useOptionalRealtime(): RealtimeContextValue | null {
  return useContext(RealtimeContext)
}
