import { useState } from "react"
import { Mic, MicOff, UserMinus, Video, VideoOff } from "lucide-react"
import { SearchInput, UserAvatar } from "@/components/ui"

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
    <aside className="w-72 sm:w-80 bg-slate-900 border-l border-slate-800 flex flex-col h-full shrink-0">
      <div className="p-3.5 border-b border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Participants ({participants.length})
          </h3>
        </div>
        {participants.length > 6 && (
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Filter participants..."
            aria-label="Filter participants"
            className="h-8 bg-slate-950 border-slate-800 text-xs text-white placeholder:text-slate-500"
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filtered.map((p) => (
          <div
            key={p.identity}
            className={`flex items-center gap-2.5 p-2.5 rounded-lg border transition-colors ${
              p.isSpeaking
                ? "bg-emerald-950/40 border-emerald-500/40"
                : "bg-slate-800/50 border-transparent"
            }`}
          >
            <UserAvatar name={p.name} size="sm" tone="indigo" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white truncate">
                {p.name} {p.isLocal ? "(You)" : ""}
              </p>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  {p.audioMuted ? (
                    <MicOff className="h-3 w-3 text-rose-400" aria-hidden="true" />
                  ) : (
                    <Mic className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  )}
                  {p.audioMuted ? "Muted" : "Mic on"}
                </span>
                <span className="inline-flex items-center gap-1">
                  {p.videoMuted ? (
                    <VideoOff className="h-3 w-3 text-slate-500" aria-hidden="true" />
                  ) : (
                    <Video className="h-3 w-3 text-blue-400" aria-hidden="true" />
                  )}
                  {p.videoMuted ? "Cam off" : "Cam on"}
                </span>
              </div>
            </div>
            {isHost && !p.isLocal && (
              <div className="flex items-center gap-1 shrink-0">
                {!p.audioMuted && (
                  <button
                    type="button"
                    onClick={() => onMuteParticipant(p.identity)}
                    className="p-1.5 rounded-md hover:bg-slate-700 text-slate-200 transition-colors"
                    title="Mute participant"
                    aria-label={`Mute ${p.name}`}
                  >
                    <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveParticipant(p.identity)}
                  className="p-1.5 rounded-md hover:bg-rose-950 text-rose-400 transition-colors"
                  title="Remove participant"
                  aria-label={`Remove ${p.name}`}
                >
                  <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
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
