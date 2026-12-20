/** Video grid component - LiveKit adaptive gallery & active speaker layouts with pagination (supports 50-100+ participants). */

import React, { useEffect, useRef, useState } from "react"
import { Participant, Track, TrackPublication } from "livekit-client"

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
      className={`relative rounded-xl overflow-hidden bg-gray-800 border-2 transition-colors flex items-center justify-center ${
        tile.isSpeaking ? "border-green-400" : "border-gray-700"
      } ${compact ? "min-h-[140px]" : "min-h-[200px]"}`}
    >
      {hasVideo ? (
        <AttachedVideo publication={tile.videoPublication} muted={tile.isLocal} />
      ) : (
        <div className="flex flex-col items-center justify-center p-4">
          <div className="w-14 h-14 rounded-full bg-primary/80 flex items-center justify-center text-white text-xl font-bold">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <span className="mt-2 text-xs text-gray-300 truncate max-w-[160px]">{displayName}</span>
        </div>
      )}

      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <span className="px-2 py-0.5 rounded bg-black/65 text-white text-xs truncate">
          {displayName} {tile.isLocal ? "(You)" : ""}
        </span>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
            tile.audioMuted ? "bg-red-600/85 text-white" : "bg-black/60 text-green-300"
          }`}
        >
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

  // Render remote audio elements for all remote participants so audio plays regardless of video page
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
    <div className="relative w-full h-full flex flex-col bg-gray-900 p-3 gap-3 overflow-hidden">
      {/* Hidden remote audio tags */}
      <div className="hidden" aria-hidden="true">
        {remoteAudioPubs.map((item) => (
          <AttachedAudio key={item.key} publication={item.pub} />
        ))}
      </div>

      {screenTile ? (
        <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
          <div className="flex-1 bg-black rounded-xl border border-gray-700 overflow-hidden relative min-h-[240px]">
            <AttachedVideo publication={screenTile.screenPublication} muted={screenTile.isLocal} contain />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/70 text-white text-xs">
              Screen share · {screenTile.participant.name || screenTile.participant.identity}
            </div>
          </div>
          <div className="lg:w-64 flex lg:flex-col gap-2 overflow-auto">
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
            <div className="lg:w-64 grid grid-cols-2 lg:grid-cols-1 gap-2 overflow-y-auto">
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
        <div className="flex items-center justify-center gap-3 pt-1 text-xs text-gray-300">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="px-3 py-1 rounded bg-gray-800 border border-gray-700 disabled:opacity-40 hover:bg-gray-700"
          >
            Previous
          </button>
          <span>
            Page {safePage + 1} of {totalPages} ({tiles.length} participants)
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="px-3 py-1 rounded bg-gray-800 border border-gray-700 disabled:opacity-40 hover:bg-gray-700"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}

export default VideoGrid
