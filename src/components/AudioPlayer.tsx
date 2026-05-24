'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Repeat, Shuffle } from 'lucide-react'
import type { Track } from '@/data/tracks'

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
  const m = Math.floor(s / 60)
  return `${m}:${Math.floor(s % 60).toString().padStart(2, '0')}`
}

export default function AudioPlayer({ playlist, currentIndex, isPlaying, onPlayPause, onNext, onPrev, onEnded, onIndexChange }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(0.85)
  const [muted, setMuted] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [buffering, setBuffering] = useState(false)

  const track = playlist[currentIndex] ?? null
  const pct = duration ? (time / duration) * 100 : 0

  useEffect(() => {
    const a = audioRef.current
    if (!a || !track) return
    setTime(0); setDuration(0); setBuffering(true)
    a.src = track.file
    a.load()
    if (isPlaying) a.play().catch(() => {})
  }, [track?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const a = audioRef.current; if (!a) return
    isPlaying ? a.play().catch(() => {}) : a.pause()
  }, [isPlaying])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume
  }, [volume, muted])

  const onTimeUpdate = useCallback(() => { if (audioRef.current) setTime(audioRef.current.currentTime) }, [])
  const onMeta      = useCallback(() => { if (audioRef.current) { setDuration(audioRef.current.duration); setBuffering(false) } }, [])
  const onEnded2    = useCallback(() => {
    if (repeat) { audioRef.current?.play(); return }
    if (shuffle) { onIndexChange(Math.floor(Math.random() * playlist.length)); return }
    onEnded()
  }, [repeat, shuffle, playlist.length, onEnded, onIndexChange])

  const seek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value)
    if (audioRef.current) audioRef.current.currentTime = v
    setTime(v)
  }

  return (
    <div className="player-bar fixed bottom-0 inset-x-0 z-50">
      {/* Thin waveform progress strip */}
      <div className="relative h-[3px] bg-[#111] cursor-pointer group">
        <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#666] to-[#bbb] pointer-events-none transition-all" style={{ width: `${pct}%` }} />
        <input type="range" min={0} max={duration || 100} step={0.1} value={time} onChange={seek}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-8 py-3 grid grid-cols-3 items-center gap-4">
        {/* Track info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.06)' }}>
            {isPlaying && !buffering
              ? <div className="eq"><span/><span/><span/></div>
              : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M9 18V5l12-2v13M9 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm12 0c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2z"/>
                </svg>
            }
          </div>
          <div className="overflow-hidden">
            <p className="text-[13px] font-semibold text-gray-200 truncate">{track?.name ?? '—'}</p>
            <p className="text-[11px] text-gray-600 mt-0.5">{fmt(time)} / {fmt(duration)}</p>
          </div>
        </div>

        {/* Controls — center */}
        <div className="flex items-center justify-center gap-2 md:gap-4">
          <button onClick={() => setShuffle(s => !s)} title="Shuffle"
            className="p-1.5 transition-colors" style={{ color: shuffle ? '#c0c0c0' : '#3a3a3a' }}>
            <Shuffle size={14} />
          </button>
          <button onClick={onPrev} className="p-2 text-gray-500 hover:text-gray-200 transition-colors">
            <SkipBack size={19} fill="currentColor" />
          </button>

          {/* Main play button */}
          <button onClick={onPlayPause} disabled={!track}
            className="relative w-11 h-11 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95 disabled:opacity-30"
            style={{ background: 'linear-gradient(145deg, #c0c0c0 0%, #787878 100%)', boxShadow: '0 4px 20px rgba(192,192,192,.2)' }}>
            {buffering
              ? <div className="w-4 h-4 border-2 border-black/40 border-t-black rounded-full animate-spin" />
              : isPlaying
                ? <Pause  size={18} fill="black" color="black" />
                : <Play   size={18} fill="black" color="black" className="ml-0.5" />
            }
          </button>

          <button onClick={onNext} className="p-2 text-gray-500 hover:text-gray-200 transition-colors">
            <SkipForward size={19} fill="currentColor" />
          </button>
          <button onClick={() => setRepeat(r => !r)} title="Repeat"
            className="p-1.5 transition-colors" style={{ color: repeat ? '#c0c0c0' : '#3a3a3a' }}>
            <Repeat size={14} />
          </button>
        </div>

        {/* Volume — right */}
        <div className="hidden md:flex items-center gap-2 justify-end">
          <button onClick={() => setMuted(m => !m)} className="text-gray-600 hover:text-gray-300 transition-colors">
            {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <input type="range" min={0} max={1} step={0.01}
            value={muted ? 0 : volume}
            onChange={e => { setVolume(+e.target.value); setMuted(false) }}
            className="w-20" />
        </div>
      </div>

      <audio ref={audioRef}
        onTimeUpdate={onTimeUpdate} onLoadedMetadata={onMeta}
        onEnded={onEnded2} onWaiting={() => setBuffering(true)} onCanPlay={() => setBuffering(false)}
        preload="auto" />
    </div>
  )
}
