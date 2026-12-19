/** Meeting room page - active video conference with controls and participant list. */

import React, { useEffect, useState, useRef } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import axios from "axios"

import { Button } from "@/components/ui/button"
import ParticipantList from "@/components/ParticipantList"
import VideoGrid from "@/components/VideoGrid"

interface MeetingRoomRouteParams {
  meetingId: string
}

interface MeetingRoomState {
  token: string
  roomName: string
  participantName: string
  cameraEnabled: boolean
  microphoneEnabled: boolean
  selectedCameraId?: string
  selectedMicId?: string
}

function MeetingRoomPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [localTracks, setLocalTracks] = useState<MediaStreamTrack[]>([])

  const roomState = (location.state as MeetingRoomState) || {}

  useEffect(() => {
    if (!roomState.token || !roomState.roomName) {
      navigate("/meetings")
      return
    }

    // Initialize media tracks based on lobby settings
    const initMedia = async () => {
      const tracks: MediaStreamTrack[] = []

      if (roomState.cameraEnabled) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: roomState.selectedCameraId
              ? { deviceId: { exact: roomState.selectedCameraId } }
              : true,
          })
          const videoTrack = stream.getVideoTracks()[0]
          if (videoTrack) tracks.push(videoTrack)
        } catch (err) {
          setError("Camera access denied")
        }
      }

      if (roomState.microphoneEnabled) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: roomState.selectedMicId
              ? { deviceId: { exact: roomState.selectedMicId } }
              : true,
          })
          const audioTrack = stream.getAudioTracks()[0]
          if (audioTrack) tracks.push(audioTrack)
        } catch (err) {
          setError("Microphone access denied")
        }
      }

      setLocalTracks(tracks)
      setIsConnected(true)
    }

    initMedia()

    return () => {
      localTracks.forEach((track) => track.stop())
    }
  }, [roomState, navigate])

  const handleLeave = () => {
    localTracks.forEach((track) => track.stop())
    navigate("/meetings")
  }

  const handleToggleCamera = () => {
    const videoTrack = localTracks.find((t) => t.kind === "video")
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled
    }
  }

  const handleToggleMicrophone = () => {
    const audioTrack = localTracks.find((t) => t.kind === "audio")
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled
    }
  }

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="mt-2 text-gray-600">Connecting to meeting...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900">
      <header className="bg-gray-800 border-b border-gray-700 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center text-white font-bold">
            M
          </div>
          <h1 className="text-lg font-bold text-white">{roomState.roomName || "Meeting"}</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400">Connected</span>
          <Button
            onClick={handleLeave}
            variant="destructive"
            size="sm"
          >
            Leave
          </Button>
        </div>
      </header>

      <div className="flex flex-col h-[calc(100vh-56px)]">
        <main className="flex-1 overflow-hidden bg-gray-900">
          <VideoGrid
            localTracks={localTracks}
            roomName={roomState.roomName || ""}
            participantName={roomState.participantName || "You"}
          />
        </main>

        <footer className="bg-gray-800 border-t border-gray-700 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              onClick={handleToggleCamera}
              variant="outline"
              size="icon"
              className={localTracks.some((t) => t.kind === "video" && !t.enabled) ? "text-red-400" : ""}
            >
              📹
            </Button>
            <Button
              onClick={handleToggleMicrophone}
              variant="outline"
              size="icon"
              className={localTracks.some((t) => t.kind === "audio" && !t.enabled) ? "text-red-400" : ""}
            >
              🎤
            </Button>
            <Button
              onClick={() => {}}
              variant="outline"
              size="icon"
            >
              🖥️
            </Button>
            <Button
              onClick={() => {}}
              variant="outline"
              size="icon"
            >
              💬
            </Button>
          </div>
          <ParticipantList roomName={roomState.roomName || ""} />
        </footer>
      </div>
    </div>
  )
}

export default MeetingRoomPage