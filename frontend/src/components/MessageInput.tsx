import React, { useEffect, useRef, useState } from "react"
import { Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { apiClient, ChatMessageItem, extractApiError } from "@/lib/api"

interface MessageInputProps {
  conversationId: number
  onMessageSent?: (msg: ChatMessageItem) => void
}

function MessageInput({ conversationId, onMessageSent }: MessageInputProps) {
  const [content, setContent] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [conversationId])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim() || sending) return

    setSending(true)
    setError(null)

    try {
      const response = await apiClient.post<ChatMessageItem>("/api/messages", {
        conversation_id: conversationId,
        content: content.trim(),
        message_type: "text",
      })
      setContent("")
      if (onMessageSent) {
        onMessageSent(response.data)
      }
      inputRef.current?.focus()
    } catch (err) {
      setError(extractApiError(err, "Failed to send message"))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="border-t border-slate-200 bg-white p-3 sm:px-4">
      {error && (
        <div className="mb-2 p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}
      <form onSubmit={handleSend} className="flex items-center gap-2">
        <Input
          ref={inputRef}
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Type a message..."
          aria-label="Message content"
          disabled={sending}
          className="h-10"
        />
        <Button
          type="submit"
          disabled={!content.trim() || sending}
          className="h-10 px-4 shrink-0"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          {sending ? "Sending..." : "Send"}
        </Button>
      </form>
    </div>
  )
}

export default MessageInput
