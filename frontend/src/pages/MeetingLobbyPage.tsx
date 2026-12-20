/** Meeting lobby page - pre-join camera/microphone selection and preview. */

import React, { useEffect, useRef, useState } from "react"
import { useSelector } from "react-redux"
import { useNavigate, useParams } from "react-router-dom"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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

    startPreview()

    return () => {
      cancelled = true
      stopStream()
    }
  }, [cameraEnabled, selectedCameraId])

  const handleJoin = async () => {
    if (!tokenData || !meeting) return
    // Stop preview camera before handing device to LiveKit Room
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
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="mt-2 text-sm text-gray-600">Preparing meeting lobby...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto bg-white p-8 rounded-lg border border-gray-200 shadow-sm space-y-4">
        <div role="alert" className="p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
        <Button onClick={() => navigate("/meetings")} className="w-full">
          Back to Meetings
        </Button>
      </div>
    )
  }

  const videoDevices = devices.filter((d) => d.kind === "videoinput")
  const audioDevices = devices.filter((d) => d.kind === "audioinput")

  return (
    <div className="max-w-lg mx-auto bg-white p-6 md:p-8 rounded-xl shadow-sm border border-gray-200">
      <div className="text-center mb-5">
        <h1 className="text-2xl font-bold text-gray-900">{meeting?.title || "Join Meeting"}</h1>
        <p className="text-xs text-gray-500 mt-1 font-mono">{tokenData?.room_name}</p>
      </div>

      {mediaWarning && (
        <div className="mb-4 p-3 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          {mediaWarning}
        </div>
      )}

      <div className="mb-5 aspect-video bg-gray-900 rounded-lg flex items-center justify-center relative overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${cameraEnabled ? "block" : "hidden"}`}
        />
        {!cameraEnabled && (
          <div className="text-gray-300 text-sm">Camera is turned off</div>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <Label htmlFor="lobby-name">Display Name</Label>
          <Input
            id="lobby-name"
            type="text"
            value={participantName}
            onChange={(e) => setParticipantName(e.target.value)}
            placeholder="Your display name"
            required
          />
        </div>

        <div className="flex gap-3">
          <Button
            type="button"
            variant={cameraEnabled ? "outline" : "secondary"}
            onClick={() => setCameraEnabled((prev) => !prev)}
            className="flex-1"
          >
            {cameraEnabled ? "📹 Camera On" : "📹 Camera Off"}
          </Button>
          <Button
            type="button"
            variant={microphoneEnabled ? "outline" : "secondary"}
            onClick={() => setMicrophoneEnabled((prev) => !prev)}
            className="flex-1"
          >
            {microphoneEnabled ? "🎤 Mic On" : "🎤 Mic Muted"}
          </Button>
        </div>

        {videoDevices.length > 0 && (
          <div>
            <Label htmlFor="lobby-camera">Camera Device</Label>
            <select
              id="lobby-camera"
              className="mt-1 w-full h-10 px-3 border border-input rounded-md text-sm bg-white"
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
          </div>
        )}

        {audioDevices.length > 0 && (
          <div>
            <Label htmlFor="lobby-mic">Microphone Device</Label>
            <select
              id="lobby-mic"
              className="mt-1 w-full h-10 px-3 border border-input rounded-md text-sm bg-white"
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
          </div>
        )}
      </div>

      <div className="mt-6 flex gap-3">
        <Button type="button" variant="outline" onClick={() => navigate("/meetings")} className="flex-1">
          Back
        </Button>
        <Button type="button" onClick={handleJoin} className="flex-1">
          Join Meeting
        </Button>
      </div>
    </div>
  )
}

export default MeetingLobbyPage
