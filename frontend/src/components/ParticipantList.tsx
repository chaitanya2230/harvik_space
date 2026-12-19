/** Participant list component - shows meeting participants with host controls. */

import React, { useState } from "react"

interface ParticipantListProps {
  roomName: string
}

interface Participant {
  identity: string
  name: string
  isHost: boolean
  isLocal: boolean
  audioEnabled: boolean
  videoEnabled: boolean
}

function ParticipantList({ roomName }: ParticipantListProps) {
  const [participants, setParticipants] = useState<Participant[]>([
    {
      identity: "local",
      name: "You",
      isHost: true,
      isLocal: true,
      audioEnabled: true,
      videoEnabled: true,
    },
  ])

  const handleMuteParticipant = (identity: string) => {
    setParticipants((prev) =>
      prev.map((p) =>
        p.identity === identity ? { ...p, audioEnabled: false } : p
      )
    )
  }

  const handleRemoveParticipant = (identity: string) => {
    setParticipants((prev) => prev.filter((p) => p.identity !== identity))
  }

  return (
    <div className="w-64 bg-gray-800 border-l border-gray-700 flex flex-col">
      <div className="p-3 border-b border-gray-700">
        <h3 className="text-sm font-bold text-white">Participants</h3>
        <p className="text-xs text-gray-400">{participants.length} total</p>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {participants.map((p) => (
          <div
            key={p.identity}
            className="flex items-center gap-2 p-2 rounded-lg bg-gray-700/50"
          >
            <div className="w-8 h-8 rounded-full bg-gray-600 flex items-center justify-center text-white text-xs font-bold">
              {p.name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white truncate">{p.name}</p>
              {p.isLocal ? (
                <p className="text-xs text-green-400">You</p>
              ) : p.isHost ? (
                <p className="text-xs text-yellow-400">Host</p>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              {!p.isLocal && (
                <button
                  onClick={() => handleMuteParticipant(p.identity)}
                  className="p-1.5 text-xs rounded hover:bg-gray-600 text-gray-300"
                  title="Mute"
                >
                  🔇
                </button>
              )}
              {!p.isLocal && p.isHost && (
                <button
                  onClick={() => handleRemoveParticipant(p.identity)}
                  className="p-1.5 text-xs rounded hover:bg-red-900/20 text-red-400"
                  title="Remove"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default ParticipantList