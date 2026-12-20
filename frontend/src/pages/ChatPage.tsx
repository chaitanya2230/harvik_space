/** Team chat page - direct and group conversations with real-time WebSocket messaging and file sharing. */

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"

import ConversationList from "@/components/ConversationList"
import FileUpload from "@/components/FileUpload"
import MessageInput from "@/components/MessageInput"
import MessageThread from "@/components/MessageThread"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  apiClient,
  buildWsUrl,
  ChatMessageItem,
  ConversationItem,
  extractApiError,
  UserDirectoryEntry,
} from "@/lib/api"
import { RootState } from "@/redux/store"

function ChatPage() {
  const { token, user } = useSelector((state: RootState) => state.auth)

  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [selectedConversation, setSelectedConversation] = useState<ConversationItem | null>(null)
  const [messages, setMessages] = useState<ChatMessageItem[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [showNewModal, setShowNewModal] = useState(false)
  const [newConversationName, setNewConversationName] = useState("")
  const [isGroup, setIsGroup] = useState(false)
  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([])
  const [directorySearch, setDirectorySearch] = useState("")
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<number[]>([])
  const [wsConnected, setWsConnected] = useState(false)
  const [showFiles, setShowFiles] = useState(false)

  const wsRef = useRef<WebSocket | null>(null)
  const selectedIdRef = useRef<number | null>(null)

  useEffect(() => {
    selectedIdRef.current = selectedConversation?.id ?? null
  }, [selectedConversation?.id])

  const loadConversations = useCallback(async () => {
    try {
      const [convRes, dirRes] = await Promise.all([
        apiClient.get<ConversationItem[]>("/api/conversations"),
        apiClient.get<UserDirectoryEntry[]>("/api/users/directory?limit=200"),
      ])
      setConversations(convRes.data)
      setDirectory(dirRes.data.filter((u) => u.id !== user?.id))
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load conversations"))
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  const loadMessages = useCallback(async (conversationId: number) => {
    setMessagesLoading(true)
    try {
      const res = await apiClient.get<ChatMessageItem[]>(
        `/api/messages/conversation/${conversationId}`
      )
      setMessages(res.data)
      await apiClient.post(`/api/messages/conversation/${conversationId}/read`).catch(() => {})
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c))
      )
    } catch (err) {
      setError(extractApiError(err, "Failed to load messages"))
    } finally {
      setMessagesLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedConversation?.id) {
      loadMessages(selectedConversation.id)
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ conversation_id: selectedConversation.id }))
      }
    }
  }, [selectedConversation?.id, loadMessages])

  // Real-time WebSocket connection with automatic reconnect
  useEffect(() => {
    if (!token) return
    let cancelled = false
    let reconnectTimer: number | undefined

    const connectWs = () => {
      if (cancelled) return
      const ws = new WebSocket(buildWsUrl("/ws/chat", token))
      wsRef.current = ws

      ws.onopen = () => {
        if (cancelled) return
        setWsConnected(true)
        if (selectedIdRef.current) {
          ws.send(JSON.stringify({ conversation_id: selectedIdRef.current }))
        }
      }

      ws.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as {
            event?: string
            conversation_id?: number
            message?: ChatMessageItem
          }
          if (!payload.event || !payload.message) return

          if (payload.conversation_id === selectedIdRef.current) {
            const incoming = payload.message
            if (payload.event === "message_created") {
              setMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [incoming, ...prev]
              )
              apiClient
                .post(`/api/messages/conversation/${incoming.conversation_id}/read`)
                .catch(() => {})
            } else if (payload.event === "message_edited") {
              setMessages((prev) =>
                prev.map((m) => (m.id === incoming.id ? incoming : m))
              )
            } else if (payload.event === "message_deleted") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === incoming.id ? { ...m, is_deleted: true, content: "" } : m
                )
              )
            }
          } else if (payload.event === "message_created" && payload.conversation_id) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === payload.conversation_id
                  ? { ...c, unread_count: c.unread_count + 1 }
                  : c
              )
            )
          }
        } catch {
          // Ignore invalid WS frames
        }
      }

      ws.onclose = () => {
        if (cancelled) return
        setWsConnected(false)
        reconnectTimer = window.setTimeout(connectWs, 3000)
      }
    }

    connectWs()

    return () => {
      cancelled = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [token])

  const handleCreateConversation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (selectedParticipantIds.length === 0) {
      setError("Select at least one participant")
      return
    }
    if (!isGroup && selectedParticipantIds.length !== 1) {
      setError("Direct conversations require exactly one recipient")
      return
    }

    try {
      const response = await apiClient.post<ConversationItem>("/api/conversations", {
        name: isGroup ? newConversationName.trim() || "Group Chat" : null,
        is_group: isGroup,
        participant_ids: selectedParticipantIds,
      })
      setConversations((prev) =>
        prev.some((c) => c.id === response.data.id)
          ? prev
          : [response.data, ...prev]
      )
      setSelectedConversation(response.data)
      setNewConversationName("")
      setSelectedParticipantIds([])
      setIsGroup(false)
      setShowNewModal(false)
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to create conversation"))
    }
  }

  const toggleParticipant = (uid: number) => {
    if (!isGroup) {
      setSelectedParticipantIds([uid])
      return
    }
    setSelectedParticipantIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-2 text-sm text-gray-600">Loading conversations...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm flex flex-col h-[calc(100vh-110px)] overflow-hidden">
      <div className="border-b border-gray-200 px-5 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-bold text-gray-900">Team Chat</h1>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
              wsConnected ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
            }`}
          >
            {wsConnected ? "Live" : "Reconnecting..."}
          </span>
        </div>
        <Button size="sm" onClick={() => setShowNewModal(true)}>
          + New Chat
        </Button>
      </div>

      {error && (
        <div role="alert" className="px-4 py-2 bg-red-50 text-red-700 text-xs border-b border-red-100 flex justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div
          className={`${
            selectedConversation ? "hidden md:flex" : "flex"
          } w-full md:w-72 border-r border-gray-200 bg-gray-50 flex-col shrink-0`}
        >
          <ConversationList
            conversations={conversations}
            selectedId={selectedConversation?.id ?? null}
            onSelect={(conv) => setSelectedConversation(conv)}
          />
        </div>

        <div className={`${selectedConversation ? "flex" : "hidden md:flex"} flex-1 flex-col min-w-0`}>
          {selectedConversation ? (
            <>
              <MessageThread
                conversation={selectedConversation}
                messages={messages}
                loading={messagesLoading}
                onMessageUpdated={(upd) =>
                  setMessages((prev) => prev.map((m) => (m.id === upd.id ? upd : m)))
                }
                onMessageDeleted={(id) =>
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === id ? { ...m, is_deleted: true, content: "" } : m
                    )
                  )
                }
                onToggleFiles={() => setShowFiles((prev) => !prev)}
                showFiles={showFiles}
                onBack={() => setSelectedConversation(null)}
              />
              <MessageInput
                conversationId={selectedConversation.id}
                onMessageSent={(msg) =>
                  setMessages((prev) =>
                    prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]
                  )
                }
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-gray-50 p-6">
              <div className="text-center max-w-sm">
                <h3 className="text-base font-semibold text-gray-900">Select a conversation</h3>
                <p className="text-sm text-gray-500 mt-1">
                  Choose a direct or group conversation from the left, or start a new one.
                </p>
              </div>
            </div>
          )}
        </div>

        {selectedConversation && showFiles && (
          <div className="fixed inset-0 z-40 flex justify-end bg-black/40 lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:w-80 shrink-0">
            <div className="w-80 max-w-full h-full bg-white flex flex-col shadow-xl lg:shadow-none">
              <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 lg:hidden">
                <span className="text-sm font-semibold text-gray-900">Shared Files</span>
                <button
                  type="button"
                  onClick={() => setShowFiles(false)}
                  aria-label="Close shared files"
                  className="text-sm text-gray-500 hover:text-gray-900 px-2 py-1"
                >
                  ✕
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <FileUpload conversationId={selectedConversation.id} />
              </div>
            </div>
          </div>
        )}
      </div>

      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-xl max-w-md w-full shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Start New Conversation</h2>
            <form onSubmit={handleCreateConversation} className="space-y-4">
              <div className="flex gap-4 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="convType"
                    checked={!isGroup}
                    onChange={() => {
                      setIsGroup(false)
                      setSelectedParticipantIds((prev) => prev.slice(0, 1))
                    }}
                  />
                  Direct Message
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="convType"
                    checked={isGroup}
                    onChange={() => setIsGroup(true)}
                  />
                  Group Chat
                </label>
              </div>

              {isGroup && (
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Group Name
                  </label>
                  <Input
                    type="text"
                    value={newConversationName}
                    onChange={(e) => setNewConversationName(e.target.value)}
                    placeholder="e.g. Engineering Team"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Select Colleague{isGroup ? "s" : ""}
                </label>
                <Input
                  type="search"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Filter colleagues by name or email..."
                  aria-label="Filter colleagues"
                  className="mb-2 h-8 text-xs"
                />
                {directory.length === 0 ? (
                  <p className="text-xs text-gray-500">No other active employees found.</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-md divide-y">
                    {directory
                      .filter((c) => {
                        const q = directorySearch.trim().toLowerCase()
                        if (!q) return true
                        return (
                          c.full_name.toLowerCase().includes(q) ||
                          c.email.toLowerCase().includes(q)
                        )
                      })
                      .map((colleague) => {
                      const selected = selectedParticipantIds.includes(colleague.id)
                      return (
                        <button
                          key={colleague.id}
                          type="button"
                          onClick={() => toggleParticipant(colleague.id)}
                          className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between ${
                            selected ? "bg-blue-50 text-primary font-semibold" : "hover:bg-gray-50"
                          }`}
                        >
                          <span>
                            {colleague.full_name} ({colleague.email})
                          </span>
                          {selected && <span>✓</span>}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowNewModal(false)
                    setSelectedParticipantIds([])
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={selectedParticipantIds.length === 0}>
                  Start Chat
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default ChatPage
