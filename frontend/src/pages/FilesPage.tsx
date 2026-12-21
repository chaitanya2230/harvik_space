import React, { useCallback, useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import {
  Download,
  File as FileIcon,
  FolderOpen,
  MessageSquare,
  Trash2,
  Upload,
  Video,
} from "lucide-react"

import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  DataTableColumn,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SearchInput,
  StatusBadge,
} from "@/components/ui"
import {
  apiClient,
  ConversationItem,
  extractApiError,
  FileAttachmentItem,
  MeetingItem,
} from "@/lib/api"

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

function FilesPage() {
  const navigate = useNavigate()
  const [files, setFiles] = useState<FileAttachmentItem[]>([])
  const [conversations, setConversations] = useState<ConversationItem[]>([])
  const [meetings, setMeetings] = useState<MeetingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [targetFilter, setTargetFilter] = useState<"all" | "conversation" | "meeting">("all")
  const [deleteTarget, setDeleteTarget] = useState<FileAttachmentItem | null>(null)

  const [showUpload, setShowUpload] = useState(false)
  const [targetKind, setTargetKind] = useState<"conversation" | "meeting">("conversation")
  const [selectedTargetId, setSelectedTargetId] = useState("")
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

  const loadData = useCallback(async () => {
    try {
      const [fRes, cRes, mRes] = await Promise.all([
        apiClient.get<FileAttachmentItem[]>("/api/files?limit=200"),
        apiClient.get<ConversationItem[]>("/api/conversations?limit=100"),
        apiClient.get<MeetingItem[]>("/api/meetings?limit=100"),
      ])
      setFiles(fRes.data)
      setConversations(cRes.data)
      setMeetings(mRes.data)
      setError(null)
    } catch (err) {
      setError(extractApiError(err, "Failed to load files"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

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

  const handleDelete = async (attachment: FileAttachmentItem) => {
    try {
      await apiClient.delete(`/api/files/${attachment.id}`)
      setFiles((prev) => prev.filter((f) => f.id !== attachment.id))
      setActionMessage(`Deleted "${attachment.original_filename}".`)
    } catch (err) {
      setError(extractApiError(err, "Failed to delete file"))
    }
  }

  const handleFileSelection = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) {
      setSelectedFile(null)
      return
    }
    const dotIdx = f.name.lastIndexOf(".")
    const ext = dotIdx >= 0 ? f.name.toLowerCase().substring(dotIdx) : ""
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`File type '${ext}' not allowed.`)
      setSelectedFile(null)
      e.target.value = ""
      return
    }
    if (f.size === 0 || f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setError(`File must be between 1 byte and ${MAX_FILE_SIZE_MB} MB.`)
      setSelectedFile(null)
      e.target.value = ""
      return
    }
    setSelectedFile(f)
    setError(null)
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile || !selectedTargetId) {
      setError("Select a destination conversation or meeting and choose a file.")
      return
    }
    setUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append("file", selectedFile)
      if (targetKind === "conversation") {
        formData.append("conversation_id", selectedTargetId)
      } else {
        formData.append("meeting_id", selectedTargetId)
      }
      await apiClient.post("/api/files/upload", formData)
      setSelectedFile(null)
      setSelectedTargetId("")
      setShowUpload(false)
      setActionMessage("File uploaded cleanly.")
      await loadData()
    } catch (err) {
      setError(extractApiError(err, "Failed to upload file"))
    } finally {
      setUploading(false)
    }
  }

  const filteredFiles = files.filter((f) => {
    if (targetFilter === "conversation" && !f.conversation_id) return false
    if (targetFilter === "meeting" && !f.meeting_id) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      f.original_filename.toLowerCase().includes(q) ||
      f.mime_type.toLowerCase().includes(q)
    )
  })

  const columns: DataTableColumn<FileAttachmentItem>[] = [
    {
      key: "name",
      header: "File",
      render: (f) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <FileIcon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-slate-900 truncate max-w-xs">{f.original_filename}</p>
            <p className="text-xs text-slate-500">{f.mime_type}</p>
          </div>
        </div>
      ),
    },
    {
      key: "scope",
      header: "Shared In",
      render: (f) =>
        f.conversation_id ? (
          <button
            type="button"
            onClick={() => navigate(`/chat?conv=${f.conversation_id}`)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            Conversation #{f.conversation_id}
          </button>
        ) : f.meeting_id ? (
          <button
            type="button"
            onClick={() => navigate("/meetings")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
          >
            <Video className="h-3.5 w-3.5" aria-hidden="true" />
            Meeting #{f.meeting_id}
          </button>
        ) : (
          <StatusBadge status="Unassigned" />
        ),
    },
    {
      key: "size",
      header: "Size",
      render: (f) => (
        <span className="text-xs text-slate-600 tabular-nums">
          {(f.file_size / 1024).toFixed(1)} KB
        </span>
      ),
    },
    {
      key: "created_at",
      header: "Uploaded",
      render: (f) => (
        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
          {new Date(f.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (f) => (
        <div className="inline-flex items-center justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => void handleDownload(f)}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => setDeleteTarget(f)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      ),
    },
  ]

  if (loading) {
    return <LoadingState label="Loading files..." />
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader
        title="Files"
        description="Private attachments uploaded across your conversations and meetings."
        actions={
          <Button onClick={() => setShowUpload((prev) => !prev)}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {showUpload ? "Close Upload" : "Upload File"}
          </Button>
        }
      />

      {error && <ErrorState message={error} onRetry={() => void loadData()} />}
      {actionMessage && <Alert variant="success">{actionMessage}</Alert>}

      {showUpload && (
        <form
          onSubmit={handleUpload}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            Upload Attachment to Authorized Workspace Target
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="file-target-kind" className="text-xs font-medium text-slate-700">
                Destination Type
              </label>
              <select
                id="file-target-kind"
                value={targetKind}
                onChange={(e) => {
                  setTargetKind(e.target.value as "conversation" | "meeting")
                  setSelectedTargetId("")
                }}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
              >
                <option value="conversation">Conversation</option>
                <option value="meeting">Meeting</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="file-target-id" className="text-xs font-medium text-slate-700">
                {targetKind === "conversation" ? "Conversation" : "Meeting"}
              </label>
              <select
                id="file-target-id"
                value={selectedTargetId}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"
                required
              >
                <option value="">Select destination...</option>
                {targetKind === "conversation"
                  ? conversations.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name || `Conversation #${c.id}`}
                      </option>
                    ))
                  : meetings.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="files-page-input" className="text-xs font-medium text-slate-700">
                Choose File (Max {MAX_FILE_SIZE_MB} MB)
              </label>
              <input
                id="files-page-input"
                type="file"
                accept={ALLOWED_EXTENSIONS.join(",")}
                onChange={handleFileSelection}
                className="block w-full text-xs text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowUpload(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!selectedFile || !selectedTargetId || uploading}>
              {uploading ? "Uploading..." : "Upload File"}
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(["all", "conversation", "meeting"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTargetFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border transition-colors ${
                targetFilter === tab
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab === "all" ? "All files" : `${tab}s`}
            </button>
          ))}
        </div>
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search filenames or MIME type..."
          containerClassName="w-full sm:w-72"
        />
      </div>

      <DataTable
        data={filteredFiles}
        columns={columns}
        getRowKey={(f) => f.id}
        emptyState={
          <EmptyState
            icon={FolderOpen}
            title="No files found"
            description="Upload an attachment into an authorized conversation or meeting to see it here."
          />
        }
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete File"
        description={`Permanently delete "${deleteTarget?.original_filename || ""}" from private storage?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return
          const target = deleteTarget
          setDeleteTarget(null)
          void handleDelete(target)
        }}
      />
    </div>
  )
}

export default FilesPage
