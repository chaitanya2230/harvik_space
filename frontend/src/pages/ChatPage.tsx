import React, { useCallback, useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"
import { useSearchParams } from "react-router-dom"
import { Check, MessageSquare, Plus, X } from "lucide-react"

import ConversationList from "@/components/ConversationList"
import FileUpload from "@/components/FileUpload"
import MessageInput from "@/components/MessageInput"
import MessageThread from "@/components/MessageThread"
import {
  Alert,
  Button,
  Input,
  LoadingState,
  SearchInput,
  StatusBadge,
  UserAvatar,
} from "@/components/ui"
import {
  apiClient,
  ChatMessageItem,
  ConversationItem,
  extractApiError,
  UserDirectoryEntry,
} from "@/lib/api"
import { useOptionalRealtime } from "@/lib/realtime"
import { RootState } from "@/redux/store"

function ChatPage() {
  const { user } = useSelector((state: RootState) => state.auth)
  const [searchParams, setSearchParams] = useSearchParams()
  const realtime = useOptionalRealtime()
  const wsConnected = realtime?.wsConnected ?? false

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
  const [showFiles, setShowFiles] = useState(false)

  const selectedIdRef = useRef<number | null>(null)
  const knownConversationIdsRef = useRef<Set<number>>(new Set())

  useEffect(() => {
    selectedIdRef.current = selectedConversation?.id ?? null
  }, [selectedConversation?.id])

  useEffect(() => {
    knownConversationIdsRef.current = new Set(conversations.map((c) => c.id))
  }, [conversations])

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
    void loadConversations()
  }, [loadConversations])

  useEffect(() => {
    const convParam = searchParams.get("conv")
    if (!convParam || conversations.length === 0) return
    const targetId = Number(convParam)
    if (!Number.isFinite(targetId)) return
    const target = conversations.find((c) => c.id === targetId)
    if (target) {
      setSelectedConversation(target)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, conversations, setSearchParams])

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
      void loadMessages(selectedConversation.id)
    }
  }, [selectedConversation?.id, loadMessages])

  useEffect(() => {
    if (wsConnected && selectedConversation?.id) {
      realtime?.sendWsJson({ conversation_id: selectedConversation.id })
    }
  }, [wsConnected, selectedConversation?.id, realtime])

  // Subscribe to shared WebSocket chat & conversation lifecycle events
  useEffect(() => {
    if (!realtime) return
    return realtime.subscribeEvents((payload) => {
      if (payload.event === "conversation_created") {
        void loadConversations()
        return
      }
      if (!payload.event || !payload.message) return

      const incoming = payload.message
      const targetConvId = payload.conversation_id

      if (payload.event === "message_created" && targetConvId) {
        if (!knownConversationIdsRef.current.has(targetConvId)) {
          void loadConversations()
        } else {
          setConversations((prev) => {
            const existing = prev.find((c) => c.id === targetConvId)
            if (!existing) return prev
            const updated: ConversationItem = {
              ...existing,
              updated_at: incoming.created_at || new Date().toISOString(),
              unread_count:
                targetConvId === selectedIdRef.current || incoming.sender_id === user?.id
                  ? existing.unread_count
                  : existing.unread_count + 1,
            }
            return [updated, ...prev.filter((c) => c.id !== targetConvId)]
          })
        }
      }

      if (targetConvId === selectedIdRef.current) {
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
      }
    })
  }, [realtime, loadConversations, user?.id])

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
    return <LoadingState label="Loading conversations..." />
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col h-[calc(100vh-112px)] overflow-hidden">
      <div className="border-b border-slate-200 px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-semibold text-slate-900">Team Chat</h1>
          <StatusBadge
            status={wsConnected ? "Live" : "Reconnecting..."}
            tone={wsConnected ? "success" : "warning"}
            showDot
          />
        </div>
        <Button size="sm" onClick={() => setShowNewModal(true)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          + New Chat
        </Button>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-none border-x-0 border-t-0 flex items-center justify-between py-2.5 text-xs">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-4">
            Dismiss
          </button>
        </Alert>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div
          className={`${
            selectedConversation ? "hidden md:flex" : "flex"
          } w-full md:w-72 lg:w-80 border-r border-slate-200 bg-white flex-col shrink-0 min-h-0`}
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
                onMessageSent={(msg) => {
                  setMessages((prev) =>
                    prev.some((m) => m.id === msg.id) ? prev : [msg, ...prev]
                  )
                  setConversations((prev) => {
                    const existing = prev.find((c) => c.id === msg.conversation_id)
                    if (!existing) return prev
                    const updated: ConversationItem = {
                      ...existing,
                      updated_at: msg.created_at || new Date().toISOString(),
                    }
                    return [updated, ...prev.filter((c) => c.id !== msg.conversation_id)]
                  })
                }}
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-slate-50/60 p-6">
              <div className="text-center max-w-sm space-y-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">Select a conversation</h3>
                <p className="text-xs text-slate-500">
                  Choose a direct or group conversation from the sidebar, or start a new one.
                </p>
              </div>
            </div>
          )}
        </div>

        {selectedConversation && showFiles && (
          <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:w-80 shrink-0">
            <div className="w-80 max-w-full h-full bg-white flex flex-col shadow-overlay lg:shadow-none">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 lg:hidden">
                <span className="text-sm font-semibold text-slate-900">Shared Files</span>
                <button
                  type="button"
                  onClick={() => setShowFiles(false)}
                  aria-label="Close shared files"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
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
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Start New Conversation"
        >
          <div className="bg-white p-6 rounded-2xl border border-slate-200 max-w-md w-full shadow-overlay space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Start New Conversation</h2>
              <button
                type="button"
                onClick={() => {
                  setShowNewModal(false)
                  setSelectedParticipantIds([])
                }}
                aria-label="Close dialog"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateConversation} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 text-xs font-medium">
                <label className="cursor-pointer">
                  <input
                    type="radio"
                    name="convType"
                    checked={!isGroup}
                    onChange={() => {
                      setIsGroup(false)
                      setSelectedParticipantIds((prev) => prev.slice(0, 1))
                    }}
                    className="sr-only"
                  />
                  <span
                    className={`block text-center py-1.5 rounded-md transition-colors ${
                      !isGroup ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Direct Message
                  </span>
                </label>
                <label className="cursor-pointer">
                  <input
                    type="radio"
                    name="convType"
                    checked={isGroup}
                    onChange={() => setIsGroup(true)}
                    className="sr-only"
                  />
                  <span
                    className={`block text-center py-1.5 rounded-md transition-colors ${
                      isGroup ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    Group Chat
                  </span>
                </label>
              </div>

              {isGroup && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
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
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Select Colleague{isGroup ? "s" : ""}
                </label>
                <SearchInput
                  value={directorySearch}
                  onChange={setDirectorySearch}
                  placeholder="Filter colleagues by name or email..."
                  aria-label="Filter colleagues"
                  className="mb-2 h-8 text-xs"
                />
                {directory.length === 0 ? (
                  <p className="text-xs text-slate-500">No other active employees found.</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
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
                            className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${
                              selected
                                ? "bg-blue-50 text-blue-700 font-semibold"
                                : "hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <UserAvatar name={colleague.full_name} size="xs" />
                              <span className="truncate">
                                {colleague.full_name} ({colleague.email})
                              </span>
                            </div>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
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
