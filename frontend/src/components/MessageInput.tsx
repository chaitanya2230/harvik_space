/** Message input component - compose and send messages. */

import React, { useState, useEffect, useRef } from "react"
import axios from "axios"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface MessageInputProps {
  conversationId: number
}

function MessageInput({ conversationId }: MessageInputProps) {
  const [content, setContent] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [conversationId])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim()) return

    const token = localStorage.getItem("access_token")
    if (!token) return

    setSending(true)
    setError(null)

    try {
      const response = await axios.post(
        "/api/messages",
        {
          conversation_id: conversationId,
          content: content.trim(),
          message_type: "text",
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      setContent("")
      inputRef.current?.focus()
    } catch (err: any) {
      setError("Failed to send message")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="border-t border-gray-200 bg-white p-4">
      {error && (
        <div className="mb-2 p-2 rounded bg-red-50 text-red-700 text-xs">
          {error}
        </div>
      )}
      <form onSubmit={handleSend} className="flex gap-2">
        <Input
          ref={inputRef}
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Type a message..."
          disabled={sending}
        />
        <Button
          type="submit"
          disabled={!content.trim() || sending}
          className="px-4"
        >
          Send
        </Button>
      </form>
    </div>
  )
}

export default MessageInput