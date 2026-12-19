/** Conversation list component - shows direct and group conversations. */

import React from "react"

interface ConversationListProps {
  conversations: any[]
  selectedId: number | null
  onSelect: (conversation: any) => void
}

function ConversationList({
  conversations,
  selectedId,
  onSelect,
}: ConversationListProps) {
  const handleSelect = (conv: any) => {
    onSelect(conv)
  }

  if (conversations.length === 0) {
    return (
      <div className="p-4">
        <p className="text-sm text-gray-500 text-center mt-10">
          No conversations yet. Start a new conversation to begin chatting.
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto p-2 space-y-1">
      {conversations.map((conv) => (
        <div
          key={conv.id}
          onClick={() => handleSelect(conv)}
          className={`cursor-pointer p-3 rounded-lg transition-colors ${
            conv.id === selectedId
              ? "bg-primary text-white"
              : "text-gray-700 hover:bg-gray-50"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-bold ${
                conv.is_group ? "bg-blue-500" : "bg-gray-400"
              }`}
            >
              {conv.name ? conv.name.charAt(0).toUpperCase() : "?"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">
                {conv.name || (conv.is_group ? "Group Chat" : "Direct Message")}
              </p>
              {conv.unread_count && conv.unread_count > 0 && (
                <span className="text-xs font-bold bg-primary text-white px-2 py-0.5 rounded-full mt-0.5">
                  {conv.unread_count}
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export default ConversationList