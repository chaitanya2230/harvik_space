/** Meeting lobby page - pre-join camera/microphone selection and preview. */

import React, { useState, useEffect, useRef } from "react"
import { useNavigate, useParams } from "react-router-dom"
import axios from "axios"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert } from "@/components/ui/alert"

function MeetingLobbyPage() {
  const navigate = useNavigate()
  const { meetingId } = useParams<{ meetingId: string }>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [roomName, setRoomName] = useState<string | null>(null)
  const [participantName, setParticipantName] = useState("")
  const [cameraEnabled, setCameraEnabled] = useState(true)
  const [microphoneEnabled, setMicrophoneEnabled] = useState(true)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedCameraId, setSelectedCameraId] = useState<string | undefined>()
  const [selectedMicId, setSelectedMicId] = useState<string | undefined>()
  const videoRef = useRef<HTMLVideoElement>(null)

  const meetingIdNum = meetingId ? parseInt(meetingId) : null

  useEffect(() => {
    const tokenStr = localStorage.getItem("access_token")
    if (!tokenStr) {
      navigate("/login")
      return
    }

    if (!meetingIdNum) {
      setError("No meeting ID provided")
      setLoading(false)
      return
    }

    // Request LiveKit token from backend
    axios
      .post(
        "/api/meetings/token",
        { meeting_id: meetingIdNum, participant_name: participantName },
        { headers: { Authorization: `Bearer ${tokenStr}` } }
      )
      .then((response) => {
        setToken(response.data.token)
        setRoomName(response.data.room_name)
        setLoading(false)
      })
      .catch((err) => {
        setError("Failed to get meeting token. You may not be authorized to join this meeting.")
        setLoading(false)
      })

    // Enumerate media devices
    navigator.mediaDevices
      .enumerateDevices()
      .then((deviceList) => {
        setDevices(deviceList.filter((d) => d.kind === "videoinput" || d.kind === "audioinput"))
      })
      .catch(() => {
        // Device enumeration may fail if permissions not granted yet
      })
  }, [meetingIdNum, navigate, participantName])

  useEffect(() => {
    // Preview local video if camera is enabled
    const startPreview = async () => {
      if (!cameraEnabled) return
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: selectedCameraId ? { deviceId: { exact: selectedCameraId } } : true,
          audio: false,
        })
        setLocalStream(stream)
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
      } catch (err) {
        setError("Camera access denied. You can still join without video.")
      }
    }

    startPreview()

    return () => {
      localStream?.getTracks().forEach((track) => track.stop())
    }
  }, [cameraEnabled, selectedCameraId, localStream])

  const handleJoin = () => {
    if (!token || !roomName) return
    navigate(`/meetings/${meetingId}`, {
      state: {
        token,
        roomName,
        participantName,
        cameraEnabled,
        microphoneEnabled,
        selectedCameraId,
        selectedMicId,
      },
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="mt-2 text-gray-600">Preparing meeting...</p>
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

  const videoDevices = devices.filter((d) => d.kind === "videoinput")
  const audioDevices = devices.filter((d) => d.kind === "audioinput")

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-xl shadow-xl max-w-md w-full">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
            📹
          </div>
          <h2 className="text-2xl font-bold text-gray-900">Join Meeting</h2>
          <p className="text-gray-600 mt-1">{roomName}</p>
        </div>

        {/* Video Preview */}
        <div className="mb-6 aspect-video bg-gray-100 rounded-lg flex items-center justify-center relative overflow-hidden">
          {localStream && videoRef.current ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-gray-400 text-sm">Camera preview</div>
          )}
          {!cameraEnabled && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-200">
              <span className="text-gray-500">Camera off</span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <Label>Display Name</Label>
            <Input
              type="text"
              value={participantName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setParticipantName(e.target.value)}
              placeholder="Your name"
              required
            />
          </div>

          {videoDevices.length > 0 && (
            <div>
              <Label>Camera</Label>
              <select
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white"
                value={selectedCameraId || ""}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedCameraId(e.target.value || undefined)}
              >
                <option value="">Default camera</option>
                {videoDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${videoDevices.indexOf(d) + 1}`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setCameraEnabled(!cameraEnabled)}
                className={`mt-2 text-xs ${cameraEnabled ? "text-red-600" : "text-green-600"} hover:underline`}
              >
                {cameraEnabled ? "Disable camera" : "Enable camera"}
              </button>
            </div>
          )}

          {audioDevices.length > 0 && (
            <div>
              <Label>Microphone</Label>
              <select
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm bg-white"
                value={selectedMicId || ""}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedMicId(e.target.value || undefined)}
              >
                <option value="">Default microphone</option>
                {audioDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Microphone ${audioDevices.indexOf(d) + 1}`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setMicrophoneEnabled(!microphoneEnabled)}
                className={`mt-2 text-xs ${microphoneEnabled ? "text-red-600" : "text-green-600"} hover:underline`}
              >
                {microphoneEnabled ? "Disable microphone" : "Enable microphone"}
              </button>
            </div>
          )}
        </div>

        <div className="mt-8">
          <Button onClick={handleJoin} className="w-full bg-primary text-white py-3">
            Join Meeting
          </Button>
        </div>
      </div>
    </div>
  )
}

export default MeetingLobbyPage