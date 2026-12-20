/** Participant list component - displays live room participants with search and host controls. */

import React, { useState } from "react"

export interface LiveParticipantSummary {
  identity: string
  name: string
  isLocal: boolean
  isSpeaking: boolean
  audioMuted: boolean
  videoMuted: boolean
}

interface ParticipantListProps {
  participants: LiveParticipantSummary[]
  isHost: boolean
  onMuteParticipant: (identity: string) => void
  onRemoveParticipant: (identity: string) => void
}

function ParticipantList({
  participants,
  isHost,
  onMuteParticipant,
  onRemoveParticipant,
}: ParticipantListProps) {
  const [search, setSearch] = useState("")

  const filtered = search.trim()
    ? participants.filter((p) =>
        p.name.toLowerCase().includes(search.trim().toLowerCase())
      )
    : participants

  return (
    <aside className="w-72 bg-gray-800 border-l border-gray-700 flex flex-col h-full">
      <div className="p-3 border-b border-gray-700 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Participants ({participants.length})</h3>
        </div>
        {participants.length > 6 && (
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter participants..."
            aria-label="Filter participants"
            className="w-full px-2.5 py-1.5 rounded bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-primary"
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {filtered.map((p) => (
          <div
            key={p.identity}
            className={`flex items-center gap-2 p-2 rounded-lg ${
              p.isSpeaking ? "bg-green-900/30 border border-green-500/40" : "bg-gray-700/50"
            }`}
          >
            <div className="w-8 h-8 rounded-full bg-primary/70 flex items-center justify-center text-white text-xs font-bold shrink-0">
              {p.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white truncate">
                {p.name} {p.isLocal ? "(You)" : ""}
              </p>
              <p className="text-[11px] text-gray-400">
                {p.audioMuted ? "Mic muted" : "Mic on"} · {p.videoMuted ? "Cam off" : "Cam on"}
              </p>
            </div>
            {isHost && !p.isLocal && (
              <div className="flex items-center gap-1">
                {!p.audioMuted && (
                  <button
                    type="button"
                    onClick={() => onMuteParticipant(p.identity)}
                    className="p-1 text-xs rounded hover:bg-gray-600 text-gray-200"
                    title="Mute participant"
                    aria-label={`Mute ${p.name}`}
                  >
                    🔇
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveParticipant(p.identity)}
                  className="p-1 text-xs rounded hover:bg-red-900/40 text-red-400"
                  title="Remove participant"
                  aria-label={`Remove ${p.name}`}
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  )
}

export default ParticipantList
