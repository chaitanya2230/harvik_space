/** Conversation list component - shows direct and group conversations. */

import React from "react"
import { useSelector } from "react-redux"
import { ConversationItem } from "@/lib/api"
import { RootState } from "@/redux/store"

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

  if (conversations.length === 0) {
    return (
      <div className="p-4">
        <p className="text-sm text-gray-500 text-center mt-8">
          No conversations yet. Click "New Chat" to start messaging.
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto p-2 space-y-1">
      {conversations.map((conv) => {
        const displayName =
          conv.name ||
          conv.participants
            .filter((p) => p.id !== user?.id)
            .map((p) => p.full_name)
            .join(", ") ||
          (conv.is_group ? "Group Chat" : "Direct Message")
        const isSelected = conv.id === selectedId

        return (
          <button
            key={conv.id}
            type="button"
            onClick={() => onSelect(conv)}
            className={`w-full text-left p-3 rounded-lg transition-colors flex items-center gap-3 ${
              isSelected
                ? "bg-primary text-white"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 ${
                conv.is_group ? "bg-blue-500" : "bg-gray-500"
              }`}
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium truncate">{displayName}</p>
                {conv.unread_count > 0 && !isSelected && (
                  <span className="text-[11px] font-bold bg-primary text-white px-2 py-0.5 rounded-full">
                    {conv.unread_count}
                  </span>
                )}
              </div>
              <p className={`text-xs truncate ${isSelected ? "text-blue-100" : "text-gray-500"}`}>
                {conv.is_group ? `${conv.participants.length} members` : "Direct message"}
              </p>
            </div>
          </button>
        )
      })}
    </div>
  )
}

export default ConversationList
