import { useEffect, useRef, useState } from "react"
import { Participant, Track, TrackPublication } from "livekit-client"
import { ChevronLeft, ChevronRight, Mic, MicOff, Monitor } from "lucide-react"
import { UserAvatar } from "@/components/ui"
import { cn } from "@/lib/utils"

export interface VideoTileData {
  participant: Participant
  isLocal: boolean
  isSpeaking: boolean
  videoPublication?: TrackPublication
  screenPublication?: TrackPublication
  audioMuted: boolean
}

interface VideoGridProps {
  tiles: VideoTileData[]
  layoutMode: "gallery" | "speaker"
  pageSize?: number
}

function AttachedVideo({
  publication,
  muted,
  contain = false,
}: {
  publication?: TrackPublication
  muted: boolean
  contain?: boolean
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const track = publication?.track

  useEffect(() => {
    const el = videoRef.current
    if (!el || !track || publication?.isMuted) return
    track.attach(el)
    return () => {
      track.detach(el)
    }
  }, [track, publication?.isMuted])

  if (!track || publication?.isMuted) {
    return null
  }

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={`w-full h-full ${contain ? "object-contain bg-black" : "object-cover"}`}
    />
  )
}

function AttachedAudio({ publication }: { publication?: TrackPublication }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const track = publication?.track

  useEffect(() => {
    const el = audioRef.current
    if (!el || !track) return
    track.attach(el)
    return () => {
      track.detach(el)
    }
  }, [track])

  if (!track) return null
  return <audio ref={audioRef} autoPlay />
}

function ParticipantTile({
  tile,
  compact = false,
}: {
  tile: VideoTileData
  compact?: boolean
}) {
  const displayName = tile.participant.name || tile.participant.identity || "Participant"
  const hasVideo = Boolean(tile.videoPublication?.track && !tile.videoPublication?.isMuted)

  return (
    <div
      className={cn(
        "relative rounded-xl overflow-hidden bg-slate-900 border transition-all flex items-center justify-center",
        tile.isSpeaking
          ? "border-emerald-400 ring-2 ring-emerald-400/40"
          : "border-slate-800",
        compact ? "min-h-[140px]" : "min-h-[200px]"
      )}
    >
      {hasVideo ? (
        <AttachedVideo publication={tile.videoPublication} muted={tile.isLocal} />
      ) : (
        <div className="flex flex-col items-center justify-center p-4 gap-2">
          <UserAvatar name={displayName} size="xl" tone="indigo" />
          <span className="text-xs font-medium text-slate-300 truncate max-w-[180px]">
            {displayName}
          </span>
        </div>
      )}

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-md bg-slate-950/75 backdrop-blur-sm text-white text-xs font-medium truncate">
          {displayName} {tile.isLocal ? "(You)" : ""}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium backdrop-blur-sm",
            tile.audioMuted
              ? "bg-rose-600/90 text-white"
              : "bg-slate-950/75 text-emerald-300"
          )}
        >
          {tile.audioMuted ? (
            <MicOff className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Mic className="h-3 w-3" aria-hidden="true" />
          )}
          {tile.audioMuted ? "Muted" : "Live"}
        </span>
      </div>
    </div>
  )
}

function VideoGrid({ tiles, layoutMode, pageSize = 9 }: VideoGridProps) {
  const [page, setPage] = useState(0)

  const screenTile = tiles.find(
    (t) => t.screenPublication?.track && !t.screenPublication?.isMuted
  )

  const totalPages = Math.max(1, Math.ceil(tiles.length / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const pagedTiles = tiles.slice(safePage * pageSize, (safePage + 1) * pageSize)

  useEffect(() => {
    if (page >= totalPages) {
      setPage(Math.max(0, totalPages - 1))
    }
  }, [page, totalPages])

  const remoteAudioPubs = tiles
    .filter((t) => !t.isLocal)
    .map((t) => ({
      key: t.participant.identity,
      pub: t.participant.getTrackPublication(Track.Source.Microphone),
    }))

  const activeSpeakerTile =
    tiles.find((t) => t.isSpeaking && !t.isLocal) ||
    tiles.find((t) => t.isSpeaking) ||
    tiles[0]

  const gridColsClass =
    pagedTiles.length <= 1
      ? "grid-cols-1"
      : pagedTiles.length === 2
      ? "grid-cols-1 md:grid-cols-2"
      : pagedTiles.length <= 4
      ? "grid-cols-1 sm:grid-cols-2"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"

  return (
    <div className="relative w-full h-full flex flex-col bg-slate-950 p-3 sm:p-4 gap-3 overflow-hidden">
      <div className="hidden" aria-hidden="true">
        {remoteAudioPubs.map((item) => (
          <AttachedAudio key={item.key} publication={item.pub} />
        ))}
      </div>

      {screenTile ? (
        <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
          <div className="flex-1 bg-black rounded-xl border border-slate-800 overflow-hidden relative min-h-[240px]">
            <AttachedVideo publication={screenTile.screenPublication} muted={screenTile.isLocal} contain />
            <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/80 backdrop-blur-sm text-white text-xs font-medium">
              <Monitor className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
              Screen share · {screenTile.participant.name || screenTile.participant.identity}
            </div>
          </div>
          <div className="lg:w-64 flex lg:flex-col gap-2.5 overflow-auto">
            {pagedTiles.slice(0, 4).map((tile) => (
              <ParticipantTile key={tile.participant.identity} tile={tile} compact />
            ))}
          </div>
        </div>
      ) : layoutMode === "speaker" && activeSpeakerTile ? (
        <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
          <div className="flex-1 min-h-0 flex">
            <div className="w-full h-full">
              <ParticipantTile tile={activeSpeakerTile} />
            </div>
          </div>
          {tiles.length > 1 && (
            <div className="lg:w-64 grid grid-cols-2 lg:grid-cols-1 gap-2.5 overflow-y-auto">
              {pagedTiles
                .filter((t) => t.participant.identity !== activeSpeakerTile.participant.identity)
                .slice(0, 5)
                .map((tile) => (
                  <ParticipantTile key={tile.participant.identity} tile={tile} compact />
                ))}
            </div>
          )}
        </div>
      ) : (
        <div className={`flex-1 grid ${gridColsClass} gap-3 auto-rows-fr min-h-0 overflow-y-auto`}>
          {pagedTiles.map((tile) => (
            <ParticipantTile key={tile.participant.identity} tile={tile} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-1 text-xs text-slate-300 tabular-nums">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-40 hover:bg-slate-800"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <span>
            Page {safePage + 1} of {totalPages} ({tiles.length} participants)
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-40 hover:bg-slate-800"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}

export default VideoGrid
