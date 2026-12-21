import { useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, Mic, MicOff, Video, VideoOff } from "lucide-react"

import {
  Alert,
  Button,
  FormField,
  Input,
  LoadingState,
  StatusBadge,
} from "@/components/ui"
import { apiClient, extractApiError, MeetingItem } from "@/lib/api"
import { RootState } from "@/redux/store"

interface LiveKitTokenPayload {
  token: string
  room_name: string
  participant_identity: string
  livekit_url: string
  is_host: boolean
}

function MeetingLobbyPage() {
  const navigate = useNavigate()
  const { meetingId } = useParams<{ meetingId: string }>()
  const { user } = useSelector((state: RootState) => state.auth)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mediaWarning, setMediaWarning] = useState<string | null>(null)
  const [meeting, setMeeting] = useState<MeetingItem | null>(null)
  const [tokenData, setTokenData] = useState<LiveKitTokenPayload | null>(null)
  const [participantName, setParticipantName] = useState(user?.full_name || "")
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [microphoneEnabled, setMicrophoneEnabled] = useState(true)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string | undefined>()
  const [selectedMicId, setSelectedMicId] = useState<string | undefined>()

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const meetingIdNum = meetingId ? Number(meetingId) : NaN

  useEffect(() => {
    if (user?.full_name && !participantName) {
      setParticipantName(user.full_name)
    }
  }, [user?.full_name])

  useEffect(() => {
    if (!Number.isFinite(meetingIdNum) || meetingIdNum <= 0) {
      setError("Invalid meeting ID")
      setLoading(false)
      return
    }

    let active = true
    Promise.all([
      apiClient.get<MeetingItem>(`/api/meetings/${meetingIdNum}`),
      apiClient.post<LiveKitTokenPayload>("/api/meetings/token", {
        meeting_id: meetingIdNum,
        participant_name: user?.full_name || undefined,
      }),
    ])
      .then(([mRes, tRes]) => {
        if (!active) return
        setMeeting(mRes.data)
        setTokenData(tRes.data)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(extractApiError(err, "You are not authorized to join this meeting."))
        setLoading(false)
      })

    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => {
          if (active) {
            setDevices(list.filter((d) => d.kind === "videoinput" || d.kind === "audioinput"))
          }
        })
        .catch(() => {})
    }

    return () => {
      active = false
    }
  }, [meetingIdNum, user?.full_name])

  useEffect(() => {
    let cancelled = false

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null
      }
    }

    const startPreview = async () => {
      stopStream()
      if (!cameraEnabled || !navigator.mediaDevices?.getUserMedia) return
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: selectedCameraId ? { deviceId: { exact: selectedCameraId } } : true,
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
        setMediaWarning(null)
      } catch {
        if (!cancelled) {
          setMediaWarning("Camera preview unavailable or permission denied. You can still join without video.")
          setCameraEnabled(false)
        }
      }
    }

    void startPreview()

    return () => {
      cancelled = true
      stopStream()
    }
  }, [cameraEnabled, selectedCameraId])

  const handleJoin = async () => {
    if (!tokenData || !meeting) return
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    try {
      await apiClient.post(`/api/meetings/${meeting.id}/join`)
    } catch {
      // Room page will handle token/join error if status changed
    }

    navigate(`/meetings/${meeting.id}`, {
      state: {
        token: tokenData.token,
        roomName: tokenData.room_name,
        livekitUrl: tokenData.livekit_url,
        isHost: tokenData.is_host,
        meetingTitle: meeting.title,
        participantName: participantName.trim() || user?.full_name || "Participant",
        cameraEnabled,
        microphoneEnabled,
        selectedCameraId,
        selectedMicId,
      },
    })
  }

  if (loading) {
    return <LoadingState label="Preparing meeting lobby..." />
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <Alert variant="destructive">{error}</Alert>
        <Button onClick={() => navigate("/meetings")} className="w-full">
          Back to Meetings
        </Button>
      </div>
    )
  }

  const videoDevices = devices.filter((d) => d.kind === "videoinput")
  const audioDevices = devices.filter((d) => d.kind === "audioinput")

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate("/meetings")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Meetings
        </button>
        {tokenData?.is_host && <StatusBadge status="Host Session" tone="info" />}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <div className="lg:col-span-3 space-y-3">
          <div className="aspect-video bg-slate-950 rounded-xl flex items-center justify-center relative overflow-hidden border border-slate-800">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraEnabled ? "block" : "hidden"}`}
            />
            {!cameraEnabled && (
              <div className="flex flex-col items-center gap-2 text-slate-400 text-sm">
                <VideoOff className="h-8 w-8 text-slate-500" aria-hidden="true" />
                <span>Camera is turned off</span>
              </div>
            )}
            <div className="absolute bottom-3 left-3 flex items-center gap-2">
              <span className="rounded-md bg-slate-950/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                {participantName || user?.full_name || "You"}
              </span>
            </div>
          </div>

          <div className="flex gap-3">
            <Button
              type="button"
              variant={cameraEnabled ? "outline" : "secondary"}
              onClick={() => setCameraEnabled((prev) => !prev)}
              className="flex-1"
            >
              {cameraEnabled ? (
                <>
                  <Video className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Camera On
                </>
              ) : (
                <>
                  <VideoOff className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  Camera Off
                </>
              )}
            </Button>
            <Button
              type="button"
              variant={microphoneEnabled ? "outline" : "secondary"}
              onClick={() => setMicrophoneEnabled((prev) => !prev)}
              className="flex-1"
            >
              {microphoneEnabled ? (
                <>
                  <Mic className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Mic On
                </>
              ) : (
                <>
                  <MicOff className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  Mic Muted
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="lg:col-span-2 flex flex-col justify-between space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              {meeting?.title || "Join Meeting"}
            </h1>
            <p className="text-xs text-slate-500 mt-1 font-mono">{tokenData?.room_name}</p>
          </div>

          {mediaWarning && <Alert variant="warning" className="text-xs">{mediaWarning}</Alert>}

          <div className="space-y-4">
            <FormField id="lobby-name" label="Display Name" required>
              <Input
                id="lobby-name"
                type="text"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder="Your display name"
                required
              />
            </FormField>

            {videoDevices.length > 0 && (
              <FormField id="lobby-camera" label="Camera Device">
                <select
                  id="lobby-camera"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg text-sm bg-white text-slate-900"
                  value={selectedCameraId || ""}
                  onChange={(e) => setSelectedCameraId(e.target.value || undefined)}
                >
                  <option value="">Default camera</option>
                  {videoDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            {audioDevices.length > 0 && (
              <FormField id="lobby-mic" label="Microphone Device">
                <select
                  id="lobby-mic"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg text-sm bg-white text-slate-900"
                  value={selectedMicId || ""}
                  onChange={(e) => setSelectedMicId(e.target.value || undefined)}
                >
                  <option value="">Default microphone</option>
                  {audioDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Microphone ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>

          <div className="pt-2 flex gap-3">
            <Button type="button" variant="outline" onClick={() => navigate("/meetings")} className="flex-1">
              Back
            </Button>
            <Button type="button" onClick={handleJoin} className="flex-1">
              Join Meeting
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default MeetingLobbyPage
