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
  invitee?: UserDirectoryEntry | null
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

export class ApiConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ApiConfigurationError"
  }
}

export interface EndpointResolutionInput {
  apiUrl?: string
  wsUrl?: string
  isProd: boolean
  sameOriginProxy?: boolean
  windowProtocol?: string
  windowHost?: string
}

export interface ResolvedEndpoints {
  apiBaseUrl: string | null
  wsBaseUrl: string | null
  error: string | null
}

function isDisallowedLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  const loopbackHost = ["local", "host"].join("")
  const loopbackIp = [127, 0, 0, 1].join(".")
  const zeroIp = [0, 0, 0, 0].join(".")
  return (
    host === loopbackHost ||
    host.endsWith(`.${loopbackHost}`) ||
    host === loopbackIp ||
    host === zeroIp ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  )
}

function normalizeUrlBase(parsed: URL, stripSuffix: RegExp): string {
  const cleanedPath = parsed.pathname.replace(stripSuffix, "").replace(/\/+$/, "")
  return `${parsed.origin}${cleanedPath}`
}

/**
 * Resolve REST and WebSocket endpoints safely across dev proxy, Docker reverse proxy,
 * and standalone Vercel HTTPS deployments without ever falling back to loopback hosts in prod.
 */
export function resolveBackendEndpoints(input: EndpointResolutionInput): ResolvedEndpoints {
  const trimmedApi = (input.apiUrl ?? "").trim()
  const trimmedWs = (input.wsUrl ?? "").trim()
  const strictStandaloneProd = input.isProd && !input.sameOriginProxy

  let parsedApi: URL | null = null
  let apiBaseUrl: string | null = ""

  if (trimmedApi) {
    try {
      parsedApi = new URL(trimmedApi)
    } catch {
      return {
        apiBaseUrl: null,
        wsBaseUrl: null,
        error: "Invalid VITE_API_URL format. Provide a full backend URL (e.g. https://api.example.com).",
      }
    }

    if (strictStandaloneProd) {
      if (parsedApi.protocol !== "https:") {
        return {
          apiBaseUrl: null,
          wsBaseUrl: null,
          error: "Invalid VITE_API_URL for production: HTTPS (https://...) is required.",
        }
      }
      if (isDisallowedLoopbackHost(parsedApi.hostname)) {
        return {
          apiBaseUrl: null,
          wsBaseUrl: null,
          error: "Invalid VITE_API_URL for production: loopback hosts are not allowed in production builds.",
        }
      }
    } else if (parsedApi.protocol !== "http:" && parsedApi.protocol !== "https:") {
      return {
        apiBaseUrl: null,
        wsBaseUrl: null,
        error: "Invalid VITE_API_URL protocol: expected http:// or https://.",
      }
    }

    apiBaseUrl = normalizeUrlBase(parsedApi, /\/api\/?$/)
  } else if (strictStandaloneProd) {
    return {
      apiBaseUrl: null,
      wsBaseUrl: null,
      error:
        "Production API is not configured. Set VITE_API_URL to your HTTPS FastAPI backend URL in Vercel Environment Variables and redeploy.",
    }
  }

  let wsBaseUrl: string | null = null

  if (trimmedWs) {
    let parsedWs: URL
    try {
      parsedWs = new URL(trimmedWs)
    } catch {
      return {
        apiBaseUrl: null,
        wsBaseUrl: null,
        error: "Invalid VITE_WS_URL format. Provide a full WebSocket URL (e.g. wss://api.example.com).",
      }
    }

    if (strictStandaloneProd) {
      if (parsedWs.protocol !== "wss:") {
        return {
          apiBaseUrl: null,
          wsBaseUrl: null,
          error: "Invalid VITE_WS_URL for production: WSS (wss://...) is required.",
        }
      }
      if (isDisallowedLoopbackHost(parsedWs.hostname)) {
        return {
          apiBaseUrl: null,
          wsBaseUrl: null,
          error: "Invalid VITE_WS_URL for production: loopback hosts are not allowed in production builds.",
        }
      }
    } else if (parsedWs.protocol !== "ws:" && parsedWs.protocol !== "wss:") {
      return {
        apiBaseUrl: null,
        wsBaseUrl: null,
        error: "Invalid VITE_WS_URL protocol: expected ws:// or wss://.",
      }
    }

    wsBaseUrl = normalizeUrlBase(parsedWs, /\/ws\/?$/)
  } else if (parsedApi) {
    const wsProtocol = parsedApi.protocol === "https:" ? "wss:" : "ws:"
    const cleanedPath = parsedApi.pathname.replace(/\/api\/?$/, "").replace(/\/+$/, "")
    wsBaseUrl = `${wsProtocol}//${parsedApi.host}${cleanedPath}`
  } else {
    const winProto =
      input.windowProtocol ?? (typeof window !== "undefined" ? window.location.protocol : "http:")
    const winHost =
      input.windowHost ?? (typeof window !== "undefined" ? window.location.host : "")
    if (winHost) {
      const wsProtocol = winProto === "https:" ? "wss:" : "ws:"
      wsBaseUrl = `${wsProtocol}//${winHost}`
    }
  }

  return {
    apiBaseUrl,
    wsBaseUrl,
    error: null,
  }
}

const isProductionRuntime =
  import.meta.env.PROD && import.meta.env.MODE !== "test"

export const runtimeEndpointConfig = resolveBackendEndpoints({
  apiUrl: import.meta.env.VITE_API_URL as string | undefined,
  wsUrl: import.meta.env.VITE_WS_URL as string | undefined,
  isProd: isProductionRuntime,
  sameOriginProxy: import.meta.env.VITE_USE_SAME_ORIGIN_PROXY === "true",
})

export const runtimeApiConfigError: string | null = runtimeEndpointConfig.error

export const apiClient = axios.create({
  baseURL: runtimeEndpointConfig.apiBaseUrl ?? "",
  timeout: 15000,
})

apiClient.interceptors.request.use((config) => {
  if (runtimeApiConfigError) {
    return Promise.reject(new ApiConfigurationError(runtimeApiConfigError))
  }
  const token = localStorage.getItem("access_token")
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export function buildWsUrl(path: string, ticket: string): string {
  if (runtimeEndpointConfig.error || !runtimeEndpointConfig.wsBaseUrl) {
    throw new ApiConfigurationError(
      runtimeEndpointConfig.error || "WebSocket backend endpoint is not configured."
    )
  }
  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  return `${runtimeEndpointConfig.wsBaseUrl}${normalizedPath}?ticket=${encodeURIComponent(ticket)}`
}

export function extractApiError(err: unknown, fallback = "An unexpected error occurred"): string {
  if (err instanceof ApiConfigurationError) {
    return err.message
  }
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: unknown; error?: unknown } | undefined
    if (typeof data?.detail === "string") return data.detail
    if (typeof data?.error === "string") return data.error
  }
  return fallback
}
