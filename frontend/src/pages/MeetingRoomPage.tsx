import React, { useCallback, useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"
import { useLocation, useNavigate, useParams } from "react-router-dom"
import {
  ConnectionState,
  Participant,
  Room,
  RoomEvent,
  Track,
  VideoPresets,
} from "livekit-client"
import {
  Hand,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Send,
  ThumbsUp,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react"

import ParticipantList, { LiveParticipantSummary } from "@/components/ParticipantList"
import { Button, ConfirmDialog } from "@/components/ui"
import VideoGrid, { VideoTileData } from "@/components/VideoGrid"
import { apiClient, extractApiError, MeetingItem } from "@/lib/api"
import { RootState } from "@/redux/store"
import { cn } from "@/lib/utils"

interface MeetingRoomState {
  token: string
  roomName: string
  livekitUrl: string
  isHost: boolean
  meetingTitle?: string
  participantName: string
  cameraEnabled: boolean
  microphoneEnabled: boolean
  selectedCameraId?: string
  selectedMicId?: string
}

interface InMeetingChatItem {
  id: string
  sender: string
  text: string
  timestamp: string
  kind: "chat" | "reaction"
}

function MeetingRoomPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { meetingId } = useParams<{ meetingId: string }>()
  const { user } = useSelector((state: RootState) => state.auth)

  const initialState = (location.state as MeetingRoomState | null) || null
  const meetingIdNum = meetingId ? Number(meetingId) : NaN

  const [connState, setConnState] = useState<string>("connecting")
  const [error, setError] = useState<string | null>(null)
  const [roomTitle, setRoomTitle] = useState<string>(initialState?.meetingTitle || "Meeting")
  const [isHost, setIsHost] = useState<boolean>(initialState?.isHost || false)
  const [camEnabled, setCamEnabled] = useState<boolean>(initialState?.cameraEnabled ?? false)
  const [micEnabled, setMicEnabled] = useState<boolean>(initialState?.microphoneEnabled ?? true)
  const [screenSharing, setScreenSharing] = useState<boolean>(false)
  const [layoutMode, setLayoutMode] = useState<"gallery" | "speaker">("gallery")
  const [sidePanel, setSidePanel] = useState<"participants" | "chat" | null>("participants")
  const [tiles, setTiles] = useState<VideoTileData[]>([])
  const [participantSummaries, setParticipantSummaries] = useState<LiveParticipantSummary[]>([])
  const [chatMessages, setChatMessages] = useState<InMeetingChatItem[]>([])
  const [chatDraft, setChatDraft] = useState("")
  const [reactionBanner, setReactionBanner] = useState<string | null>(null)
  const [reconnectNonce, setReconnectNonce] = useState(0)
  const [confirmAction, setConfirmAction] = useState<
    { kind: "end" } | { kind: "remove"; identity: string } | null
  >(null)

  const roomRef = useRef<Room | null>(null)
  const reactionTimerRef = useRef<number | null>(null)

  const syncParticipants = useCallback((room: Room) => {
    const activeSpeakers = new Set(room.activeSpeakers.map((p) => p.identity))
    const allParticipants: Participant[] = [
      room.localParticipant,
      ...Array.from(room.remoteParticipants.values()),
    ]

    const nextTiles: VideoTileData[] = allParticipants.map((p) => {
      const camPub = p.getTrackPublication(Track.Source.Camera)
      const micPub = p.getTrackPublication(Track.Source.Microphone)
      const screenPub = p.getTrackPublication(Track.Source.ScreenShare)
      return {
        participant: p,
        isLocal: p === room.localParticipant,
        isSpeaking: activeSpeakers.has(p.identity) || p.isSpeaking,
        videoPublication: camPub,
        screenPublication: screenPub,
        audioMuted: !micPub || micPub.isMuted,
      }
    })

    const nextSummaries: LiveParticipantSummary[] = nextTiles.map((t) => ({
      identity: t.participant.identity,
      name: t.participant.name || t.participant.identity,
      isLocal: t.isLocal,
      isSpeaking: t.isSpeaking,
      audioMuted: t.audioMuted,
      videoMuted: !t.videoPublication || t.videoPublication.isMuted,
    }))

    setTiles(nextTiles)
    setParticipantSummaries(nextSummaries)

    const localCamPub = room.localParticipant.getTrackPublication(Track.Source.Camera)
    const localMicPub = room.localParticipant.getTrackPublication(Track.Source.Microphone)
    const localScreenPub = room.localParticipant.getTrackPublication(Track.Source.ScreenShare)
    setCamEnabled(Boolean(localCamPub && !localCamPub.isMuted))
    setMicEnabled(Boolean(localMicPub && !localMicPub.isMuted))
    setScreenSharing(Boolean(localScreenPub && !localScreenPub.isMuted))
  }, [])

  useEffect(() => {
    if (!Number.isFinite(meetingIdNum) || meetingIdNum <= 0) {
      navigate("/meetings", { replace: true })
      return
    }

    let cancelled = false
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: VideoPresets.h540.resolution,
      },
      publishDefaults: {
        simulcast: true,
      },
    })
    roomRef.current = room

    const connectRoom = async () => {
      try {
        const useInitialToken = reconnectNonce === 0
        let token = useInitialToken ? initialState?.token : undefined
        let livekitUrl = useInitialToken ? initialState?.livekitUrl : undefined
        let hostFlag = initialState?.isHost ?? false
        let title = initialState?.meetingTitle || "Meeting"

        if (!token || !livekitUrl) {
          const [mRes, tRes] = await Promise.all([
            apiClient.get<MeetingItem>(`/api/meetings/${meetingIdNum}`),
            apiClient.post<{
              token: string
              room_name: string
              livekit_url: string
              is_host: boolean
            }>("/api/meetings/token", {
              meeting_id: meetingIdNum,
              participant_name: user?.full_name || undefined,
            }),
          ])
          title = mRes.data.title
          token = tRes.data.token
          livekitUrl = tRes.data.livekit_url
          hostFlag = tRes.data.is_host
          await apiClient.post(`/api/meetings/${meetingIdNum}/join`).catch(() => {})
        }

        if (cancelled) return
        setRoomTitle(title)
        setIsHost(hostFlag)

        const refresh = () => {
          if (!cancelled) syncParticipants(room)
        }

        room
          .on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
            if (!cancelled) setConnState(state)
          })
          .on(RoomEvent.ParticipantConnected, refresh)
          .on(RoomEvent.ParticipantDisconnected, refresh)
          .on(RoomEvent.TrackPublished, refresh)
          .on(RoomEvent.TrackUnpublished, refresh)
          .on(RoomEvent.TrackSubscribed, refresh)
          .on(RoomEvent.TrackUnsubscribed, refresh)
          .on(RoomEvent.TrackMuted, refresh)
          .on(RoomEvent.TrackUnmuted, refresh)
          .on(RoomEvent.LocalTrackPublished, refresh)
          .on(RoomEvent.LocalTrackUnpublished, refresh)
          .on(RoomEvent.ActiveSpeakersChanged, refresh)
          .on(RoomEvent.Disconnected, () => {
            if (!cancelled) setConnState("disconnected")
          })
          .on(RoomEvent.DataReceived, (payload: Uint8Array, participant?: Participant) => {
            if (cancelled) return
            try {
              const decoded = JSON.parse(new TextDecoder().decode(payload)) as {
                kind?: string
                text?: string
              }
              const sender = participant?.name || participant?.identity || "Participant"
              if (decoded.kind === "reaction" && decoded.text) {
                setReactionBanner(`${sender} reacted ${decoded.text}`)
                if (reactionTimerRef.current) {
                  window.clearTimeout(reactionTimerRef.current)
                }
                reactionTimerRef.current = window.setTimeout(() => {
                  setReactionBanner(null)
                }, 3000)
              }
              if (decoded.text) {
                setChatMessages((prev) => [
                  ...prev,
                  {
                    id: `${Date.now()}_${Math.random()}`,
                    sender,
                    text: decoded.text || "",
                    timestamp: new Date().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                    kind: decoded.kind === "reaction" ? "reaction" : "chat",
                  },
                ])
              }
            } catch {
              // Ignore malformed data packets
            }
          })

        await room.connect(livekitUrl, token)
        if (cancelled) {
          await room.disconnect()
          return
        }

        setConnState("connected")

        if (initialState?.microphoneEnabled ?? true) {
          try {
            await room.localParticipant.setMicrophoneEnabled(true, {
              deviceId: initialState?.selectedMicId,
            })
            setMicEnabled(true)
          } catch {
            setMicEnabled(false)
          }
        } else {
          setMicEnabled(false)
        }

        if (initialState?.cameraEnabled ?? false) {
          try {
            await room.localParticipant.setCameraEnabled(true, {
              deviceId: initialState?.selectedCameraId,
            })
            setCamEnabled(true)
          } catch {
            setCamEnabled(false)
          }
        } else {
          setCamEnabled(false)
        }

        syncParticipants(room)
      } catch (err) {
        if (!cancelled) {
          setError(extractApiError(err, "Failed to connect to LiveKit meeting server"))
          setConnState("failed")
        }
      }
    }

    void connectRoom()

    return () => {
      cancelled = true
      if (reactionTimerRef.current) {
        window.clearTimeout(reactionTimerRef.current)
        reactionTimerRef.current = null
      }
      void room.disconnect()
      roomRef.current = null
    }
  }, [meetingIdNum, reconnectNonce])

  const handleLeave = async () => {
    void roomRef.current?.disconnect()
    if (Number.isFinite(meetingIdNum)) {
      await apiClient.post(`/api/meetings/${meetingIdNum}/leave`).catch(() => {})
    }
    navigate("/meetings")
  }

  const handleEndMeeting = () => {
    setConfirmAction({ kind: "end" })
  }

  const executeEndMeeting = async () => {
    try {
      await apiClient.post(`/api/meetings/${meetingIdNum}/end`)
      void roomRef.current?.disconnect()
      navigate("/meetings")
    } catch (err) {
      setError(extractApiError(err, "Failed to end meeting"))
    }
  }

  const handleToggleCamera = async () => {
    const room = roomRef.current
    if (!room) return
    const next = !camEnabled
    try {
      await room.localParticipant.setCameraEnabled(next)
      setCamEnabled(next)
      syncParticipants(room)
    } catch {
      setError("Could not toggle camera (permission denied or unavailable)")
    }
  }

  const handleToggleMic = async () => {
    const room = roomRef.current
    if (!room) return
    const next = !micEnabled
    try {
      await room.localParticipant.setMicrophoneEnabled(next)
      setMicEnabled(next)
      syncParticipants(room)
    } catch {
      setError("Could not toggle microphone (permission denied or unavailable)")
    }
  }

  const handleToggleScreenShare = async () => {
    const room = roomRef.current
    if (!room) return
    const next = !screenSharing
    try {
      await room.localParticipant.setScreenShareEnabled(next)
      setScreenSharing(next)
      syncParticipants(room)
    } catch {
      setError("Screen sharing cancelled or not permitted by browser")
    }
  }

  const sendDataPacket = async (kind: "chat" | "reaction", text: string) => {
    const room = roomRef.current
    if (!room || !text.trim()) return
    const bytes = new TextEncoder().encode(JSON.stringify({ kind, text: text.trim() }))
    await room.localParticipant.publishData(bytes, { reliable: true })
    const sender = room.localParticipant.name || user?.full_name || "You"
    setChatMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random()}`,
        sender,
        text: text.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        kind,
      },
    ])
  }

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatDraft.trim()) return
    await sendDataPacket("chat", chatDraft)
    setChatDraft("")
  }

  const handleMuteParticipant = async (identity: string) => {
    try {
      await apiClient.post(`/api/meetings/${meetingIdNum}/participants/${identity}/mute`, {
        muted: true,
      })
    } catch (err) {
      setError(extractApiError(err, "Failed to mute participant"))
    }
  }

  const handleRemoveParticipant = (identity: string) => {
    setConfirmAction({ kind: "remove", identity })
  }

  const executeRemoveParticipant = async (identity: string) => {
    try {
      await apiClient.delete(`/api/meetings/${meetingIdNum}/participants/${identity}`)
    } catch (err) {
      setError(extractApiError(err, "Failed to remove participant"))
    }
  }

  if (connState === "connecting") {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" aria-hidden="true" />
          <p className="text-sm text-slate-300">Connecting to LiveKit media server...</p>
        </div>
      </div>
    )
  }

  if (connState === "failed" && error) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 max-w-md w-full space-y-4 shadow-overlay">
          <h2 className="text-lg font-semibold text-slate-900">Unable to Join Meeting</h2>
          <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
          <Button onClick={() => navigate("/meetings")} className="w-full">
            Back to Meetings
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen bg-slate-950 flex flex-col text-white overflow-hidden">
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm sm:text-base font-semibold truncate">{roomTitle}</h1>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium capitalize",
              connState === "connected"
                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                : connState === "reconnecting"
                ? "bg-amber-950 text-amber-300 border border-amber-800"
                : "bg-rose-950 text-rose-300 border border-rose-800"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                connState === "connected"
                  ? "bg-emerald-400"
                  : connState === "reconnecting"
                  ? "bg-amber-400"
                  : "bg-rose-400"
              )}
            />
            {connState}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === "gallery" ? "speaker" : "gallery"))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium transition-colors"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            {layoutMode === "gallery" ? "Speaker View" : "Gallery View"}
          </button>
          {isHost && (
            <Button onClick={handleEndMeeting} variant="destructive" size="sm">
              End All
            </Button>
          )}
          <Button onClick={handleLeave} variant="destructive" size="sm">
            <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
            Leave
          </Button>
        </div>
      </header>

      {error && (
        <div className="bg-rose-950/90 border-b border-rose-800 text-rose-100 text-xs px-4 py-2 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {reactionBanner && (
        <div className="bg-blue-600/95 text-white text-xs text-center py-1.5 font-medium">
          {reactionBanner}
        </div>
      )}

      {connState === "disconnected" && (
        <div
          role="alert"
          className="bg-amber-950/95 border-b border-amber-800 text-amber-100 text-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <span>You were disconnected from the meeting room.</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="text-slate-900 bg-white hover:bg-slate-100 border-0"
              onClick={() => {
                setError(null)
                setConnState("connecting")
                setReconnectNonce((n) => n + 1)
              }}
            >
              Rejoin
            </Button>
            <Button size="sm" variant="destructive" onClick={() => navigate("/meetings")}>
              Back to Meetings
            </Button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <main className="flex-1 min-w-0">
          <VideoGrid tiles={tiles} layoutMode={layoutMode} />
        </main>

        {sidePanel === "participants" && (
          <ParticipantList
            participants={participantSummaries}
            isHost={isHost}
            onMuteParticipant={(id) => void handleMuteParticipant(id)}
            onRemoveParticipant={handleRemoveParticipant}
          />
        )}

        {sidePanel === "chat" && (
          <aside className="w-72 sm:w-80 bg-slate-900 border-l border-slate-800 flex flex-col h-full shrink-0">
            <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">In-Meeting Chat</h3>
              <button
                type="button"
                onClick={() => setSidePanel(null)}
                aria-label="Close in-meeting chat"
                className="p-1 rounded-md text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center mt-10">No messages yet.</p>
              ) : (
                chatMessages.map((msg) => (
                  <div key={msg.id} className="bg-slate-800/80 border border-slate-700/60 rounded-lg p-2.5 text-xs">
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span className="font-semibold text-slate-200">{msg.sender}</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                    </div>
                    <p className="text-white break-words leading-relaxed">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="p-3 border-t border-slate-800 flex gap-2">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Message room..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <Button type="submit" size="sm">
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Send
              </Button>
            </form>
          </aside>
        )}
      </div>

      <footer className="bg-slate-900 border-t border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleToggleMic()}
            aria-label={micEnabled ? "Mute microphone" : "Unmute microphone"}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors",
              micEnabled
                ? "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
                : "bg-rose-600 hover:bg-rose-700 text-white"
            )}
          >
            {micEnabled ? (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {micEnabled ? "Mic On" : "Muted"}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            aria-label={camEnabled ? "Turn off camera" : "Turn on camera"}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors",
              camEnabled
                ? "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
                : "bg-rose-600 hover:bg-rose-700 text-white"
            )}
          >
            {camEnabled ? (
              <Video className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {camEnabled ? "Cam On" : "Cam Off"}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleScreenShare()}
            aria-label={screenSharing ? "Stop screen share" : "Share screen"}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors",
              screenSharing
                ? "bg-blue-600 text-white"
                : "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
            )}
          >
            {screenSharing ? (
              <MonitorOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <MonitorUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {screenSharing ? "Stop Share" : "Share Screen"}
          </button>
          <button
            type="button"
            onClick={() => void sendDataPacket("reaction", "👍")}
            aria-label="Send thumbs up reaction"
            className="inline-flex items-center justify-center p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
            title="Thumbs up"
          >
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void sendDataPacket("reaction", "✋")}
            aria-label="Raise hand"
            className="inline-flex items-center justify-center p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
            title="Raise hand"
          >
            <Hand className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSidePanel((p) => (p === "participants" ? null : "participants"))
            }
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors",
              sidePanel === "participants"
                ? "bg-blue-600 text-white"
                : "bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            )}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Participants ({participantSummaries.length})
          </button>
          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === "chat" ? null : "chat"))}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors",
              sidePanel === "chat"
                ? "bg-blue-600 text-white"
                : "bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            Chat
          </button>
        </div>
      </footer>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction?.kind === "end" ? "End Meeting" : "Remove Participant"}
        description={
          confirmAction?.kind === "end"
            ? "End this meeting for everyone and disconnect all participants?"
            : "Remove this participant from the active meeting?"
        }
        confirmLabel={confirmAction?.kind === "end" ? "End Meeting" : "Remove"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return
          const action = confirmAction
          setConfirmAction(null)
          if (action.kind === "end") {
            void executeEndMeeting()
          } else {
            void executeRemoveParticipant(action.identity)
          }
        }}
      />
    </div>
  )
}

export default MeetingRoomPage
