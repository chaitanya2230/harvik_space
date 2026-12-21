import { useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"
import { ArrowLeft, Edit2, MessageSquare, Paperclip, Trash2 } from "lucide-react"
import { LoadingState, UserAvatar } from "@/components/ui"
import { apiClient, ChatMessageItem, ConversationItem, extractApiError } from "@/lib/api"
import { RootState } from "@/redux/store"
import { cn } from "@/lib/utils"

interface MessageThreadProps {
  conversation: ConversationItem
  messages: ChatMessageItem[]
  loading: boolean
  onMessageUpdated: (updated: ChatMessageItem) => void
  onMessageDeleted: (messageId: number) => void
  onToggleFiles: () => void
  showFiles: boolean
  onBack?: () => void
}

function MessageThread({
  conversation,
  messages,
  loading,
  onMessageUpdated,
  onMessageDeleted,
  onToggleFiles,
  showFiles,
  onBack,
}: MessageThreadProps) {
  const { user } = useSelector((state: RootState) => state.auth)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editDraft, setEditDraft] = useState("")
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages.length, conversation.id])

  const displayName =
    conversation.name ||
    conversation.participants
      .filter((p) => p.id !== user?.id)
      .map((p) => p.full_name)
      .join(", ") ||
    (conversation.is_group ? "Group Chat" : "Direct Message")

  const handleSaveEdit = async (messageId: number) => {
    if (!editDraft.trim()) return
    try {
      const res = await apiClient.put<ChatMessageItem>(`/api/messages/${messageId}`, {
        content: editDraft.trim(),
      })
      onMessageUpdated(res.data)
      setEditingId(null)
      setEditDraft("")
      setActionError(null)
    } catch (err) {
      setActionError(extractApiError(err, "Failed to edit message"))
    }
  }

  const handleDelete = async (messageId: number) => {
    try {
      await apiClient.delete(`/api/messages/${messageId}`)
      onMessageDeleted(messageId)
      setActionError(null)
    } catch (err) {
      setActionError(extractApiError(err, "Failed to delete message"))
    }
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white">
        <LoadingState compact label="Loading messages..." />
      </div>
    )
  }

  const orderedMessages = messages.slice().reverse()

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-white min-h-0">
      <div className="border-b border-slate-200 px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to conversations"
              className="md:hidden inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Chats
            </button>
          )}
          <UserAvatar name={displayName} isGroup={conversation.is_group} size="sm" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">{displayName}</h2>
            <p className="text-xs text-slate-500 truncate">
              {conversation.is_group
                ? `Group · ${conversation.participants.length} members`
                : "Direct conversation"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleFiles}
          aria-pressed={showFiles}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors shrink-0",
            showFiles
              ? "bg-blue-600 text-white border-blue-600"
              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
          )}
        >
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
          Shared Files
        </button>
      </div>

      {actionError && (
        <div className="px-4 py-2 bg-rose-50 text-rose-700 text-xs border-b border-rose-100">
          {actionError}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-slate-50/40">
        {orderedMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-14 text-slate-400">
            <MessageSquare className="h-7 w-7 text-slate-300 mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-600">No messages yet</p>
            <p className="text-xs text-slate-400 mt-0.5">Send a message below to begin.</p>
          </div>
        ) : (
          orderedMessages.map((msg) => {
            const isOwn = user?.id === msg.sender_id
            return (
              <div
                key={msg.id}
                className={`flex ${isOwn ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={cn(
                    "max-w-[80%] sm:max-w-[72%] px-3.5 py-2.5 rounded-2xl break-words shadow-xs",
                    isOwn
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-white border border-slate-200 text-slate-900 rounded-bl-sm"
                  )}
                >
                  {!isOwn && msg.sender_name && (
                    <div className="text-[11px] font-semibold text-slate-600 mb-0.5">
                      {msg.sender_name}
                    </div>
                  )}

                  {msg.is_deleted ? (
                    <span
                      className={cn(
                        "text-xs italic",
                        isOwn ? "text-blue-100" : "text-slate-400"
                      )}
                    >
                      This message was deleted
                    </span>
                  ) : editingId === msg.id ? (
                    <div className="space-y-2 min-w-[200px]">
                      <input
                        type="text"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-md text-xs text-slate-900 bg-white border border-blue-200"
                      />
                      <div className="flex gap-2 justify-end text-[11px]">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="underline"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(msg.id)}
                          className="font-semibold underline"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  )}

                  <div
                    className={cn(
                      "mt-1 flex items-center justify-end gap-2 text-[10px] tabular-nums",
                      isOwn ? "text-blue-100" : "text-slate-400"
                    )}
                  >
                    <span>
                      {new Date(msg.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {msg.edited_at && !msg.is_deleted && <span>· Edited</span>}
                    {isOwn && !msg.is_deleted && editingId !== msg.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(msg.id)
                            setEditDraft(msg.content)
                          }}
                          className="inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Edit2 className="h-2.5 w-2.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(msg.id)}
                          className="inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}
        <div ref={messagesEndRef} />
      </div>
    </div>
  )
}

export default MessageThread
