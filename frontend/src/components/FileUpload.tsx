/** File upload and attachment list component (Phase 5). */

import React, { useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"
import { apiClient, extractApiError, FileAttachmentItem } from "@/lib/api"
import { RootState } from "@/redux/store"

interface FileUploadProps {
  conversationId?: number
  meetingId?: number
  onUploadComplete?: (file: FileAttachmentItem) => void
}

const MAX_FILE_SIZE_MB = 25
const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".png",
  ".jpg",
  ".jpeg",
  ".txt",
  ".csv",
]

function FileUpload({
  conversationId,
  meetingId,
  onUploadComplete,
}: FileUploadProps) {
  const { user } = useSelector((state: RootState) => state.auth)
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [files, setFiles] = useState<FileAttachmentItem[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    const endpoint = conversationId
      ? `/api/files/conversation/${conversationId}`
      : meetingId
      ? `/api/files/meeting/${meetingId}`
      : "/api/files"

    apiClient
      .get<FileAttachmentItem[]>(endpoint)
      .then((res) => {
        if (active) setFiles(res.data)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [conversationId, meetingId])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (!selectedFile) return

    const dotIdx = selectedFile.name.lastIndexOf(".")
    const ext = dotIdx >= 0 ? selectedFile.name.toLowerCase().substring(dotIdx) : ""
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`File type '${ext}' not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`)
      setFile(null)
      e.target.value = ""
      return
    }

    if (selectedFile.size === 0) {
      setError("Empty file is not allowed")
      setFile(null)
      e.target.value = ""
      return
    }

    if (selectedFile.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setError(`File size exceeds maximum of ${MAX_FILE_SIZE_MB} MB`)
      setFile(null)
      e.target.value = ""
      return
    }

    setFile(selectedFile)
    setError(null)
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return

    setLoading(true)
    setError(null)

    try {
      const formData = new FormData()
      formData.append("file", file)
      if (conversationId) formData.append("conversation_id", String(conversationId))
      if (meetingId) formData.append("meeting_id", String(meetingId))

      const response = await apiClient.post<{
        id: number
        original_filename: string
        file_size: number
        mime_type: string
        created_at: string
      }>("/api/files/upload", formData)

      const newItem: FileAttachmentItem = {
        id: response.data.id,
        uploader_id: user?.id || 0,
        conversation_id: conversationId ?? null,
        meeting_id: meetingId ?? null,
        original_filename: response.data.original_filename,
        file_size: response.data.file_size,
        mime_type: response.data.mime_type,
        created_at: response.data.created_at,
      }
      setFiles((prev) => [newItem, ...prev])
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
      if (onUploadComplete) onUploadComplete(newItem)
    } catch (err) {
      setError(extractApiError(err, "Failed to upload file"))
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = async (attachment: FileAttachmentItem) => {
    try {
      const res = await apiClient.get<Blob>(`/api/files/${attachment.id}/download`, {
        responseType: "blob",
      })
      const blobUrl = URL.createObjectURL(res.data)
      const link = document.createElement("a")
      link.href = blobUrl
      link.download = attachment.original_filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(blobUrl)
    } catch (err) {
      setError(extractApiError(err, "Failed to download file"))
    }
  }

  const handleDelete = async (attachmentId: number) => {
    try {
      await apiClient.delete(`/api/files/${attachmentId}`)
      setFiles((prev) => prev.filter((f) => f.id !== attachmentId))
    } catch (err) {
      setError(extractApiError(err, "Failed to delete file"))
    }
  }

  return (
    <div className="bg-white p-4 border-l border-gray-200 flex flex-col h-full overflow-y-auto">
      <h3 className="text-sm font-semibold text-gray-900 mb-3">Shared Files</h3>

      {error && (
        <div role="alert" className="mb-3 p-2.5 rounded bg-red-50 text-red-700 text-xs">
          {error}
        </div>
      )}

      <form onSubmit={handleUpload} className="space-y-2.5 mb-4">
        <div className="border border-dashed border-gray-300 rounded-lg p-3">
          <input
            ref={fileInputRef}
            id="file-input"
            type="file"
            accept={ALLOWED_EXTENSIONS.join(",")}
            className="block w-full text-xs text-gray-600 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-blue-50 file:text-blue-700"
            onChange={handleFileChange}
          />
          <p className="mt-1.5 text-[11px] text-gray-500">
            Max {MAX_FILE_SIZE_MB} MB · {ALLOWED_EXTENSIONS.join(", ")}
          </p>
        </div>
        <button
          type="submit"
          disabled={!file || loading}
          className="w-full px-3 py-1.5 bg-primary text-white rounded-md text-xs font-medium disabled:opacity-50"
        >
          {loading ? "Uploading..." : "Upload File"}
        </button>
      </form>

      {files.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-4">No files shared yet.</p>
      ) : (
        <ul className="space-y-2">
          {files.map((f) => (
            <li
              key={f.id}
              className="p-2.5 bg-gray-50 rounded-md border border-gray-100 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-800 truncate">{f.original_filename}</p>
                <p className="text-[10px] text-gray-500">
                  {(f.file_size / 1024).toFixed(1)} KB
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownload(f)}
                  className="text-xs text-primary hover:underline"
                >
                  Download
                </button>
                {user?.id === f.uploader_id && (
                  <button
                    type="button"
                    onClick={() => handleDelete(f.id)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default FileUpload
