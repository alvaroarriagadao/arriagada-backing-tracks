'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ListMusic, Maximize, Minimize, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Volume2, VolumeX,
} from 'lucide-react'
import { formatTime } from '@/lib/format-time'
import { percent, type LoadState } from '@/lib/track-loader'
import type { Track } from '@/types/track'
import css from './player.module.css'

const SKIP = 10

interface Props {
  track: Track | null
  state: LoadState | undefined
  isPlaying: boolean
  show: boolean        // pantalla completa
  listOpen: boolean    // lista abierta sobre la animación
  hotkeys: boolean
  onPlayPause: () => void
  onNext: () => void
  onPrev: () => void
  onEnded: (shuffle: boolean) => void
  onBlocked: () => void
  onBroken: () => void
  onToggleShow: () => void
  onToggleList: () => void
}

export default function AudioPlayer({
  track, state, isPlaying, show, listOpen, hotkeys,
  onPlayPause, onNext, onPrev, onEnded, onBlocked, onBroken, onToggleShow, onToggleList,
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [time, setTime]       = useState(0)
  const [dur, setDur]         = useState(0)
  const [vol, setVol]         = useState(0.85)
  const [muted, setMuted]     = useState(false)
  const [repeat, setRepeat]   = useState(false)
  const [shuffle, setShuffle] = useState(false)

  // Solo existe cuando la pista completa está en este equipo: nunca se reproduce desde la red.
  const src = state?.src

  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    if (src) a.src = src
    else { a.pause(); a.removeAttribute('src') }
    a.load()
  }, [track?.id, src])

  useEffect(() => {
    const a = audioRef.current
    if (!a || !src) return
    if (!isPlaying) { a.pause(); return }
    a.play().catch((e: DOMException) => { if (e.name === 'NotAllowedError') onBlocked() })
  }, [isPlaying, track?.id, src, onBlocked])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : vol
  }, [vol, muted])

  const seek = useCallback((value: number) => {
    const a = audioRef.current
    if (!a || !Number.isFinite(a.duration)) return
    a.currentTime = Math.min(Math.max(0, value), a.duration)
    setTime(a.currentTime)
  }, [])
  const skip = useCallback((seconds: number) => seek((audioRef.current?.currentTime ?? 0) + seconds), [seek])

  const handleEnded = () => {
    if (repeat) { seek(0); audioRef.current?.play().catch(() => {}) }
    else onEnded(shuffle)
  }

  useEffect(() => {
    if (!hotkeys) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target.closest('input, [aria-roledescription]')) return
      if (e.key === ' ') {
        if (target.closest('button, a')) return
        if (!e.repeat) onPlayPause()
      }
      else if (e.key === 'ArrowLeft') skip(-SKIP)
      else if (e.key === 'ArrowRight') skip(SKIP)
      else if (e.key === 'ArrowUp') { if (!e.repeat) onPrev() }
      else if (e.key === 'ArrowDown') { if (!e.repeat) onNext() }
      else if (e.key === 'f' || e.key === 'F') { if (!e.repeat) onToggleShow() }
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hotkeys, skip, onPlayPause, onPrev, onNext, onToggleShow])

  return (
    <section className={css.dock} aria-label="Reproductor">
      <div className={css.seek}>
        <span>{formatTime(time)}</span>
        <input
          type="range" min={0} max={dur || 1} step={0.1} value={Math.min(time, dur || 1)} disabled={!src}
          onChange={e => seek(Number(e.target.value))}
          aria-label="Ir a otra parte de la canción" aria-valuetext={formatTime(time)}
          style={{ '--played': `${dur ? (time / dur) * 100 : 0}%` } as React.CSSProperties}
        />
        <span>{formatTime(dur)}</span>
      </div>

      <div className={css.controls}>
        <div className={css.nowText}>
          <p className={css.nowName}>{track?.name ?? 'Sin pistas'}</p>
          <p className={css.nowArtist}>
            {track && !src ? `Cargando ${percent(state)} %` : track?.artist}
          </p>
        </div>

        <div className={css.transport}>
          <button type="button" className={css.option} onClick={() => setShuffle(s => !s)} aria-pressed={shuffle} aria-label="Orden al azar" title="Orden al azar">
            <Shuffle size={22} />
          </button>
          <button type="button" onClick={onPrev} aria-label="Canción anterior" title="Canción anterior (flecha arriba)">
            <SkipBack size={28} fill="currentColor" />
          </button>
          <button type="button" className={css.jump} onClick={() => skip(-SKIP)} disabled={!src} aria-label={`Retroceder ${SKIP} segundos`} title="Retroceder (flecha izquierda)">
            −{SKIP}
          </button>
          <button type="button" className={css.play} onClick={onPlayPause} disabled={!src} aria-label={isPlaying ? 'Pausar' : 'Reproducir'} title="Espacio">
            {isPlaying ? <Pause size={34} fill="currentColor" /> : <Play size={34} fill="currentColor" />}
          </button>
          <button type="button" className={css.jump} onClick={() => skip(SKIP)} disabled={!src} aria-label={`Adelantar ${SKIP} segundos`} title="Adelantar (flecha derecha)">
            +{SKIP}
          </button>
          <button type="button" onClick={onNext} aria-label="Canción siguiente" title="Canción siguiente (flecha abajo)">
            <SkipForward size={28} fill="currentColor" />
          </button>
          <button type="button" className={css.option} onClick={() => setRepeat(r => !r)} aria-pressed={repeat} aria-label="Repetir canción" title="Repetir canción">
            <Repeat size={22} />
          </button>
        </div>

        <div className={css.extras}>
          <div className={css.volume}>
            <button type="button" onClick={() => setMuted(m => !m)} aria-label={muted ? 'Activar sonido' : 'Silenciar'}>
              {muted || vol === 0 ? <VolumeX size={22} /> : <Volume2 size={22} />}
            </button>
            <input
              type="range" min={0} max={1} step={0.01} value={muted ? 0 : vol} aria-label="Volumen"
              onChange={e => { setVol(Number(e.target.value)); setMuted(false) }}
              style={{ '--played': `${(muted ? 0 : vol) * 100}%` } as React.CSSProperties}
            />
          </div>
          {show && (
            <button type="button" className={css.wide} onClick={onToggleList} aria-pressed={listOpen} aria-label="Canciones">
              <ListMusic size={22} /> <span>Canciones</span>
            </button>
          )}
          <button type="button" className={css.wide} onClick={onToggleShow} aria-label={show ? 'Salir de pantalla completa' : 'Pantalla completa'} title="Tecla F">
            {show ? <Minimize size={22} /> : <Maximize size={22} />}
            <span>{show ? 'Salir' : 'Pantalla completa'}</span>
          </button>
        </div>
      </div>

      <audio
        ref={audioRef}
        preload="auto"
        onEmptied={() => { setTime(0); setDur(0) }}
        onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setDur(e.currentTarget.duration)}
        onDurationChange={e => setDur(e.currentTarget.duration)}
        onEnded={handleEnded}
        onError={() => { if (src) onBroken() }}
      />
    </section>
  )
}
