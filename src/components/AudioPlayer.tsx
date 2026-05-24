'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Repeat, Shuffle } from 'lucide-react'
import type { Track } from '@/types/track'

interface Props {
  playlist: Track[]
  currentIndex: number
  isPlaying: boolean
  onPlayPause: () => void
  onNext: () => void
  onPrev: () => void
  onEnded: () => void
  onIndexChange: (i: number) => void
}

function fmt(s: number) {
  if (!isFinite(s) || isNaN(s)) return '0:00'
  return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`
}

export default function AudioPlayer({ playlist, currentIndex, isPlaying, onPlayPause, onNext, onPrev, onEnded, onIndexChange }: Props) {
  const audioRef  = useRef<HTMLAudioElement>(null)
  const [time, setTime]       = useState(0)
  const [dur, setDur]         = useState(0)
  const [vol, setVol]         = useState(0.85)
  const [muted, setMuted]     = useState(false)
  const [repeat, setRepeat]   = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [buf, setBuf]         = useState(false)

  const track = playlist[currentIndex] ?? null
  const pct   = dur ? (time / dur) * 100 : 0

  useEffect(() => {
    const a = audioRef.current; if (!a || !track) return
    setTime(0); setDur(0); setBuf(true)
    a.src = track.url; a.load()
    if (isPlaying) a.play().catch(() => {})
  }, [track?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const a = audioRef.current; if (!a) return
    isPlaying ? a.play().catch(() => {}) : a.pause()
  }, [isPlaying])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : vol
  }, [vol, muted])

  const onTU  = useCallback(() => { if (audioRef.current) setTime(audioRef.current.currentTime) }, [])
  const onMeta= useCallback(() => { if (audioRef.current) { setDur(audioRef.current.duration); setBuf(false) } }, [])
  const onEnd = useCallback(() => {
    if (repeat)  { audioRef.current?.play(); return }
    if (shuffle) { onIndexChange(Math.floor(Math.random() * playlist.length)); return }
    onEnded()
  }, [repeat, shuffle, playlist.length, onEnded, onIndexChange])

  const seek  = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = +e.target.value
    if (audioRef.current) audioRef.current.currentTime = v
    setTime(v)
  }

  return (
    /* fixed bottom-0, full width on mobile, right 50% on desktop */
    <div className="fixed bottom-0 left-0 right-0 lg:left-1/2 z-50"
      style={{ background: 'rgba(4,4,4,0.96)', backdropFilter: 'blur(24px)', borderTop: '1px solid rgba(255,255,255,0.06)' }}>

      {/* Thin progress strip */}
      <div className="relative h-[2px] bg-[#111] cursor-pointer">
        <div className="absolute inset-y-0 left-0 pointer-events-none transition-all duration-100"
          style={{ width: `${pct}%`, background: 'linear-gradient(to right, #555, #b0b0b0)' }} />
        <input type="range" min={0} max={dur || 100} step={0.1} value={time} onChange={seek}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
      </div>

      <div className="px-4 py-3 flex items-center gap-3">

        {/* Track info */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.06)' }}>
            {isPlaying && !buf
              ? <div className="eq"><span /><span /><span /></div>
              : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#444" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M9 18V5l12-2v13M9 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm12 0c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2z" />
                </svg>
            }
          </div>
          <div className="overflow-hidden min-w-0">
            <p className="text-[12px] font-semibold truncate text-gray-300">{track?.name ?? '—'}</p>
            <p className="text-[10px] text-gray-700 mt-0.5">{fmt(time)} / {fmt(dur)}</p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => setShuffle(s => !s)} className="p-1 transition-colors"
            style={{ color: shuffle ? '#b0b0b0' : '#2e2e2e' }} title="Shuffle">
            <Shuffle size={13} />
          </button>
          <button onClick={onPrev} className="p-1.5 text-gray-600 hover:text-gray-200 transition-colors">
            <SkipBack size={17} fill="currentColor" />
          </button>

          {/* Play button */}
          <button onClick={onPlayPause} disabled={!track}
            className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95 disabled:opacity-30"
            style={{ background: 'linear-gradient(145deg, #b0b0b0, #666)', boxShadow: '0 3px 16px rgba(192,192,192,0.2)' }}>
            {buf
              ? <div className="w-4 h-4 border-2 border-black/40 border-t-black rounded-full animate-spin" />
              : isPlaying
                ? <Pause  size={16} fill="black" color="black" />
                : <Play   size={16} fill="black" color="black" className="ml-0.5" />
            }
          </button>

          <button onClick={onNext} className="p-1.5 text-gray-600 hover:text-gray-200 transition-colors">
            <SkipForward size={17} fill="currentColor" />
          </button>
          <button onClick={() => setRepeat(r => !r)} className="p-1 transition-colors"
            style={{ color: repeat ? '#b0b0b0' : '#2e2e2e' }} title="Repeat">
            <Repeat size={13} />
          </button>
        </div>

        {/* Volume */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button onClick={() => setMuted(m => !m)} className="text-gray-700 hover:text-gray-400 transition-colors">
            {muted || vol === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : vol}
            onChange={e => { setVol(+e.target.value); setMuted(false) }} className="w-16" />
        </div>
      </div>

      <audio ref={audioRef}
        onTimeUpdate={onTU} onLoadedMetadata={onMeta} onEnded={onEnd}
        onWaiting={() => setBuf(true)} onCanPlay={() => setBuf(false)} preload="auto" />
    </div>
  )
}
