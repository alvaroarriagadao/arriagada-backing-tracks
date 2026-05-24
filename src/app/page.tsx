'use client'

import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { ListMusic } from 'lucide-react'
import { TRACKS, type Track } from '@/data/tracks'
import AudioPlayer from '@/components/AudioPlayer'
import TrackList from '@/components/TrackList'

const ORDER_KEY = 'aa-track-order'

function loadOrder(): Track[] {
  if (typeof window === 'undefined') return TRACKS
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]') as string[]
    if (!saved.length) return TRACKS
    const map = new Map(TRACKS.map(t => [t.id, t]))
    const ordered = saved.map(id => map.get(id)).filter(Boolean) as Track[]
    // append any new tracks not in saved order
    const savedSet = new Set(saved)
    TRACKS.forEach(t => { if (!savedSet.has(t.id)) ordered.push(t) })
    return ordered
  } catch { return TRACKS }
}

function saveOrder(tracks: Track[]) {
  localStorage.setItem(ORDER_KEY, JSON.stringify(tracks.map(t => t.id)))
}

export default function Home() {
  const [tracks, setTracks]     = useState<Track[]>(TRACKS)
  const [index, setIndex]       = useState(0)
  const [playing, setPlaying]   = useState(false)
  const [mounted, setMounted]   = useState(false)

  useEffect(() => {
    setTracks(loadOrder())
    setMounted(true)
  }, [])

  const handlePlay = useCallback((i: number) => {
    if (i === index) { setPlaying(p => !p) } else { setIndex(i); setPlaying(true) }
  }, [index])

  const handleNext = useCallback(() => {
    setIndex(i => (i + 1) % tracks.length)
    setPlaying(true)
  }, [tracks.length])

  const handlePrev = useCallback(() => {
    setIndex(i => (i - 1 + tracks.length) % tracks.length)
    setPlaying(true)
  }, [tracks.length])

  const handleEnded = useCallback(() => {
    setIndex(i => (i + 1) % tracks.length)
    setPlaying(true)
  }, [tracks.length])

  const handleReorder = useCallback((reordered: Track[]) => {
    const playingId = tracks[index]?.id
    setTracks(reordered)
    saveOrder(reordered)
    if (playingId) {
      const newIdx = reordered.findIndex(t => t.id === playingId)
      if (newIdx !== -1) setIndex(newIdx)
    }
  }, [tracks, index])

  return (
    <main className="min-h-screen pb-28 noise relative">
      {/* ── Ambient background glow ── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full"
          style={{ background: 'radial-gradient(ellipse, rgba(120,120,120,.08) 0%, transparent 70%)' }} />
      </div>

      {/* ── Header ── */}
      <header className="sticky top-0 z-40 px-4 md:px-8"
        style={{ background: 'rgba(5,5,5,.88)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,.05)' }}>
        <div className="max-w-3xl mx-auto flex items-center justify-between py-3">
          <div className="flex items-center gap-3">
            <Image src="/logo.png" alt="Alvaro Arriagada" width={36} height={36} className="object-contain" priority />
            <div>
              <p className="text-[13px] font-bold tracking-[0.18em] text-gray-200 uppercase">Alvaro Arriagada</p>
              <p className="text-[10px] text-gray-700 tracking-[0.22em] uppercase mt-0.5">Backing Tracks</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] text-gray-600"
            style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.05)' }}>
            <ListMusic size={12} />
            <span>{tracks.length} tracks</span>
          </div>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="max-w-3xl mx-auto px-4 md:px-8 pt-12 pb-8">
        <div className="flex flex-col items-center gap-5 text-center fade-up">
          {/* Logo ring */}
          <div className="relative w-28 h-28">
            <div className="absolute inset-0 rounded-full"
              style={{ background: 'conic-gradient(from 0deg, rgba(120,120,120,.15), rgba(80,80,80,.04), rgba(120,120,120,.15))', animation: 'rotate 12s linear infinite' }} />
            <div className="absolute inset-[3px] rounded-full bg-[#050505] flex items-center justify-center">
              <Image src="/logo.png" alt="AA" width={88} height={88} className="object-contain rounded-full" />
            </div>
          </div>

          <div>
            <h1 className="text-[11px] font-bold tracking-[0.4em] text-gray-600 uppercase mb-2">Set List</h1>
            <p className="text-[11px] text-gray-700 tracking-widest uppercase">
              Arrastra · Reordena · Reproduce
            </p>
          </div>

          {/* Currently playing card */}
          {mounted && tracks[index] && (
            <div className="w-full max-w-sm px-5 py-3 rounded-2xl fade-in"
              style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.06)' }}>
              <p className="text-[10px] text-gray-700 tracking-widest uppercase mb-1">
                {playing ? 'Reproduciendo' : 'Siguiente'}
              </p>
              <p className="text-[15px] font-bold text-silver truncate">{tracks[index].name}</p>
              {tracks[index].artist && (
                <p className="text-[12px] text-gray-600 mt-0.5">{tracks[index].artist}</p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ── Divider ── */}
      <div className="max-w-3xl mx-auto px-4 md:px-8 mb-5">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px" style={{ background: 'linear-gradient(to right, transparent, rgba(255,255,255,.06), transparent)' }} />
          <span className="text-[10px] text-gray-700 tracking-[0.3em] uppercase">Tracks</span>
          <div className="flex-1 h-px" style={{ background: 'linear-gradient(to left, transparent, rgba(255,255,255,.06), transparent)' }} />
        </div>
      </div>

      {/* ── Track list ── */}
      <div className="max-w-3xl mx-auto px-4 md:px-8 pb-4">
        {mounted ? (
          <TrackList
            tracks={tracks}
            currentIndex={index}
            isPlaying={playing}
            onPlay={handlePlay}
            onReorder={handleReorder}
          />
        ) : (
          /* skeleton */
          <div className="flex flex-col gap-2">
            {TRACKS.map((_, i) => (
              <div key={i} className="h-16 rounded-xl" style={{ background: 'rgba(255,255,255,.02)', animation: `shimmer ${1 + i * .1}s ease-in-out infinite` }} />
            ))}
          </div>
        )}
      </div>

      {/* ── Audio Player ── */}
      <AudioPlayer
        playlist={tracks}
        currentIndex={index}
        isPlaying={playing}
        onPlayPause={() => setPlaying(p => !p)}
        onNext={handleNext}
        onPrev={handlePrev}
        onEnded={handleEnded}
        onIndexChange={i => { setIndex(i); setPlaying(true) }}
      />
    </main>
  )
}
