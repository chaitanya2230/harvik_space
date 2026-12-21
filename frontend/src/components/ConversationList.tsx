import { useState } from "react"
import { useSelector } from "react-redux"
import { MessageSquare } from "lucide-react"
import { SearchInput, UserAvatar } from "@/components/ui"
import { ConversationItem } from "@/lib/api"
import { RootState } from "@/redux/store"
import { cn } from "@/lib/utils"

interface ConversationListProps {
  conversations: ConversationItem[]
  selectedId: number | null
  onSelect: (conversation: ConversationItem) => void
}

function ConversationList({
  conversations,
  selectedId,
  onSelect,
}: ConversationListProps) {
  const { user } = useSelector((state: RootState) => state.auth)
  const [search, setSearch] = useState("")

  const getLabel = (conv: ConversationItem) =>
    conv.name ||
    conv.participants
      .filter((p) => p.id !== user?.id)
      .map((p) => p.full_name)
      .join(", ") ||
    (conv.is_group ? "Group Chat" : "Direct Message")

  const filtered = conversations.filter((conv) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return getLabel(conv).toLowerCase().includes(q)
  })

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="p-3 border-b border-slate-200 bg-slate-50/70">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search conversations..."
          aria-label="Search conversations"
          className="h-8 text-xs"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <MessageSquare className="h-6 w-6 text-slate-300 mb-2" aria-hidden="true" />
          <p className="text-xs text-slate-500">
            {conversations.length === 0
              ? 'No conversations yet. Click "+ New Chat" to start messaging.'
              : "No conversations match your search."}
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.map((conv) => {
            const displayName = getLabel(conv)
            const isSelected = conv.id === selectedId

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelect(conv)}
                className={cn(
                  "w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-center gap-3 border",
                  isSelected
                    ? "bg-blue-50 border-blue-200 text-slate-900"
                    : "border-transparent text-slate-700 hover:bg-slate-100/80"
                )}
              >
                <UserAvatar name={displayName} isGroup={conv.is_group} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={cn(
                        "text-sm truncate",
                        isSelected || conv.unread_count > 0
                          ? "font-semibold text-slate-900"
                          : "font-medium text-slate-800"
                      )}
                    >
                      {displayName}
                    </p>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                      {new Date(conv.updated_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-slate-500 truncate">
                      {conv.is_group ? `${conv.participants.length} members` : "Direct message"}
                    </p>
                    {conv.unread_count > 0 && !isSelected && (
                      <span className="text-[10px] font-semibold bg-blue-600 text-white px-1.5 py-0.5 rounded-full tabular-nums">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default ConversationList
