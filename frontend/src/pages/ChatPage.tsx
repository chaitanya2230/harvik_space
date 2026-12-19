/** Team chat page - direct and group conversations with real-time messaging. */

import React, { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"
import axios from "axios"

import ConversationList from "@/components/ConversationList"
import MessageThread from "@/components/MessageThread"
import MessageInput from "@/components/MessageInput"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

function ChatPage() {
  const navigate = useNavigate()
  const [conversations, setConversations] = useState<any[]>([])
  const [selectedConversation, setSelectedConversation] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [newConversationName, setNewConversationName] = useState("")
  const [isGroup, setIsGroup] = useState(false)
  const [participantEmails, setParticipantEmails] = useState("")

  useEffect(() => {
    const token = localStorage.getItem("access_token")
    if (!token) {
      navigate("/login")
      return
    }

    axios
      .get("/api/conversations", {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((response) => {
        setConversations(response.data)
        setLoading(false)
      })
      .catch((err) => {
        setError("Failed to load conversations")
        setLoading(false)
      })
  }, [navigate])

  const handleSelectConversation = (conversation: any) => {
    setSelectedConversation(conversation)
  }

  const handleCreateConversation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const token = localStorage.getItem("access_token")
    if (!token) return

    try {
      const participantIds: number[] = []
      if (isGroup && participantEmails) {
        // In a real app, emails would be resolved to user IDs via the API
        // For now, we'll need a user lookup endpoint
      }

      const response = await axios.post(
        "/api/conversations",
        {
          name: isGroup ? newConversationName || undefined : null,
          is_group: isGroup,
          participant_ids: participantIds,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      setConversations([...conversations, response.data])
      setSelectedConversation(response.data)
      setNewConversationName("")
      setParticipantEmails("")
      setIsGroup(false)
    } catch (err: any) {
      setError("Failed to create conversation")
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="mt-2 text-gray-600">Loading conversations...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-lg shadow-xl max-w-md w-full">
          <div className="p-3 rounded bg-red-100 text-red-800">{error}</div>
          <Button onClick={() => navigate("/dashboard")} className="w-full">
            Back to Dashboard
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col h-screen">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold text-gray-900">Team Chat</h1>
          <Button
            onClick={() => setSelectedConversation(null)}
            variant="outline"
            size="sm"
            disabled={!selectedConversation}
          >
            New Conversation
          </Button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Conversation List Sidebar */}
        <div className="w-80 border-r border-gray-200 bg-white flex flex-col">
          <ConversationList
            conversations={conversations}
            selectedId={selectedConversation?.id}
            onSelect={handleSelectConversation}
          />
        </div>

        {/* Conversation Content */}
        <div className="flex-1 flex flex-col min-w-0">
          {selectedConversation ? (
            <>
              <MessageThread
                conversation={selectedConversation}
                conversations={conversations}
              />
              <MessageInput conversationId={selectedConversation.id} />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-gray-50">
              <div className="text-center">
                <div className="w-16 h-16 rounded-full bg-gray-200 flex items-center justify-center mx-auto mb-4">
                  💬
                </div>
                <h3 className="text-lg font-bold text-gray-900">Select a conversation</h3>
                <p className="text-gray-600 mt-1">Choose a conversation from the sidebar to start messaging.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Conversation Modal (inline for simplicity) */}
      {selectedConversation === null && !error && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl max-w-md w-full shadow-xl">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Start New Conversation</h2>
            <form onSubmit={handleCreateConversation}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Conversation Type
                  </label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="convType"
                        value="direct"
                        checked={!isGroup}
                        onChange={() => setIsGroup(false)}
                        className="form-radio"
                      />
                      Direct Message
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="convType"
                        value="group"
                        checked={isGroup}
                        onChange={() => setIsGroup(true)}
                        className="form-radio"
                      />
                      Group Chat
                    </label>
                  </div>
                </div>

                {isGroup && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Group Name
                    </label>
                    <Input
                      type="text"
                      value={newConversationName}
                      onChange={(e) => setNewConversationName(e.target.value)}
                      placeholder="e.g. Project Alpha Team"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Participant Emails (comma-separated)
                  </label>
                    <Input
                    type="text"
                    value={participantEmails}
                    onChange={(e) => setParticipantEmails(e.target.value)}
                    placeholder="alice@harvik.space, bob@harvik.space"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    For direct messages, enter the other person's email.
                  </p>
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button
                  type="button"
                  onClick={() => setSelectedConversation(null)}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button type="submit" className="w-full">
                  Create Conversation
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