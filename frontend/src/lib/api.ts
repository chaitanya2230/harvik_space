import axios from "axios"

export interface UserProfile {
  id: number
  full_name: string
  email: string
  role: "ADMIN" | "EMPLOYEE" | string
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface UserDirectoryEntry {
  id: number
  full_name: string
  email: string
}

export interface MeetingItem {
  id: number
  title: string
  description: string | null
  room_name: string
  created_by: number
  scheduled_start: string | null
  scheduled_end: string | null
  timezone_name: string
  status: "scheduled" | "active" | "ended" | "cancelled" | string
  is_recording: boolean
  created_at: string
  updated_at: string
}

export interface MeetingParticipantItem {
  id: number
  meeting_id: number
  user_id: number
  full_name?: string | null
  email?: string | null
  joined_at: string | null
  left_at: string | null
  is_host: boolean
}

export interface ConversationItem {
  id: number
  name: string | null
  is_group: boolean
  created_by: number
  unread_count: number
  participants: UserDirectoryEntry[]
  created_at: string
  updated_at: string
}

export interface ChatMessageItem {
  id: number
  conversation_id: number
  sender_id: number
  sender_name?: string | null
  content: string
  message_type: string
  edited_at: string | null
  is_deleted: boolean
  created_at: string
  updated_at: string
}

export interface InvitationItem {
  id: number
  meeting_id: number
  inviter_id: number
  invitee_id: number
  status: "pending" | "accepted" | "declined" | string
  responded_at: string | null
  created_at: string
  inviter: UserDirectoryEntry | null
  meeting: {
    id: number
    title: string
    room_name: string
    status: string
    scheduled_start: string | null
  } | null
}

export interface NotificationItem {
  id: number
  user_id: number
  type: string
  title: string
  content: string | null
  is_read: boolean
  read_at: string | null
  related_entity_type: string | null
  related_entity_id: number | null
  created_at: string
}

export interface FileAttachmentItem {
  id: number
  uploader_id: number
  conversation_id: number | null
  meeting_id: number | null
  original_filename: string
  file_size: number
  mime_type: string
  created_at: string
}

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined) || ""
export const apiClient = axios.create({
  baseURL: rawApiUrl.replace(/\/api\/?$/, "").replace(/\/$/, ""),
  timeout: 15000,
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token")
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export function buildWsUrl(path: string, token: string): string {
  const envWs = import.meta.env.VITE_WS_URL as string | undefined
  if (envWs && envWs.startsWith("ws")) {
    const base = envWs.replace(/\/ws\/?$/, "")
    return `${base}${path}?token=${encodeURIComponent(token)}`
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:"
  return `${proto}//${window.location.host}${path}?token=${encodeURIComponent(token)}`
}

export function extractApiError(err: unknown, fallback = "An unexpected error occurred"): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: unknown; error?: unknown } | undefined
    if (typeof data?.detail === "string") return data.detail
    if (typeof data?.error === "string") return data.error
  }
  return fallback
}
