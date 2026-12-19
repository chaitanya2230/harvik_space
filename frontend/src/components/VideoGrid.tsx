/** Video grid component - gallery layout for meeting participants. */

import React, { useEffect, useRef, useState } from "react"

interface VideoGridProps {
  localTracks: MediaStreamTrack[]
  roomName: string
  participantName: string
}

interface ParticipantVideo {
  identity: string
  name: string
  track: MediaStreamTrack | null
  isLocal: boolean
}

function VideoGrid({ localTracks, roomName, participantName }: VideoGridProps) {
  const [participants, setParticipants] = useState<ParticipantVideo[]>([
    {
      identity: "local",
      name: participantName,
      track: localTracks.find((t) => t.kind === "video") || null,
      isLocal: true,
    },
  ])

  const containerRef = useRef<HTMLDivElement>(null)

  // In a production implementation, this would connect to LiveKit
  // and receive remote participant tracks via the LiveKit React SDK.
  // For now, we render the local video track and placeholder tiles.
  useEffect(() => {
    // Attach local video track to a video element if available
    const localTrack = participants.find((p) => p.isLocal)?.track
    if (localTrack && containerRef.current) {
      // Track attachment would be handled by LiveKit SDK in production
    }
  }, [localTracks])

  const tileCount = Math.max(participants.length, 4)
  const isLargeGrid = tileCount > 4
  const tileSize = isLargeGrid ? "w-1/2 h-1/2 md:w-1/3 md:h-1/3" : "w-full h-full"

  return (
    <div className="relative w-full h-full bg-gray-900 overflow-hidden">
      {/* Main video area - local participant or pinned speaker */}
      <div className={`absolute inset-0 ${tileSize} flex items-center justify-center`}>
        <div className="relative w-full h-full bg-gray-800">
          {participants[0]?.track ? (
            <video
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="w-24 h-24 bg-gray-700 rounded-full flex items-center justify-center text-white text-2xl font-bold">
                {participants[0]?.name.charAt(0) || "U"}
              </div>
              <span className="mt-2 text-gray-400 text-sm">{participants[0]?.name}</span>
            </div>
          )}
          <div className="absolute bottom-4 left-4 text-white text-sm font-medium">
            {participants[0]?.name}
          </div>
        </div>
      </div>

      {/* Additional participant tiles (gallery view) */}
      {tileCount > 1 && (
        <div className="absolute inset-0 flex flex-wrap gap-2 p-2 pointer-events-none">
          {[...Array(tileCount - 1)].map((_, i) => (
            <div
              key={i}
              className={`relative w-24 h-24 md:w-32 md:h-32 bg-gray-800 rounded-lg overflow-hidden flex items-center justify-center pointer-events-auto`}
            >
              <div className="w-12 h-12 bg-gray-600 rounded-full flex items-center justify-center text-white text-sm font-bold">
                P{i + 1}
              </div>
              <span className="absolute bottom-1 left-0 right-0 text-center text-xs text-gray-400">
                Participant {i + 1}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Connection status indicator */}
      <div className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 bg-green-900/50 border border-green-500/30 rounded-full text-green-400 text-xs">
        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
        Connected to {roomName}
      </div>
    </div>
  )
}

export default VideoGrid