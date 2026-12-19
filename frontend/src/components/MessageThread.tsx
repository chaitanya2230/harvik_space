/** Message thread component - displays messages in a conversation. */

import React, { useEffect, useRef, useState } from "react"
import axios from "axios"

interface MessageThreadProps {
  conversation: any
  conversations: any[]
}

function MessageThread({ conversation, conversations }: MessageThreadProps) {
  const [messages, setMessages] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    const token = localStorage.getItem("access_token")
    if (!token || !conversation?.id) return

    axios
      .get(`/api/messages/conversation/${conversation.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        setMessages(response.data)
        setLoading(false)
        scrollToBottom()
      })
      .catch(() => {
        setLoading(false)
      })
  }, [conversation?.id])

  // Mark conversation as read when viewed
  useEffect(() => {
    const token = localStorage.getItem("access_token")
    if (!token || !conversation?.id) return

    axios
      .post(
        `/api/messages/conversation/${conversation.id}/read`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      )
      .catch(() => {
        // Silently fail - read status is best-effort
      })
  }, [conversation?.id])

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="mt-2 text-gray-600">Loading messages...</p>
        </div>
      </div>
    )
  }

  const otherParticipants = (conversations || []).find((c) => c.id === conversation.id)

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-white">
      <div className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold ${
              conversation.is_group ? "bg-blue-500" : "bg-gray-400"
            }`}
          >
            {conversation.name ? conversation.name.charAt(0).toUpperCase() : "?"}
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              {conversation.name ||
                (conversation.is_group ? "Group Chat" : "Direct Message")}
            </h2>
            <p className="text-xs text-gray-500">
              {conversation.is_group ? "Group conversation" : "Direct message"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="text-center text-gray-400 text-sm mt-10">
            No messages yet. Start the conversation!
          </div>
        ) : (
          messages
            .slice()
            .reverse()
            .map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.is_deleted ? "opacity-50" : ""
                } ${msg.sender_is_current_user ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[80%] px-4 py-2 rounded-lg rounded-tr-none rounded-tl-none break-words ${
                    msg.sender_is_current_user
                      ? "bg-primary text-white"
                      : "bg-gray-100 text-gray-900"
                  }`}
                >
                  {msg.is_deleted ? (
                    <span className="text-gray-400 text-sm italic">This message was deleted</span>
                  ) : (
                    <span>{msg.content}</span>
                  )}
                  <div className="text-[10px] text-gray-400 mt-1 text-right">
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                  {msg.edited_at && (
                    <div className="text-[10px] text-gray-500 text-right">
                      Edited
                    </div>
                  )}
                </div>
              </div>
            ))
        )}
        <div ref={messagesEndRef} />
      </div>
    </div>
  )
}

export default MessageThread