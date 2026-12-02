'use client'

import { useEffect, useState } from 'react'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { formatTime } from '@/lib/format-time'
import { percent, type LoadState } from '@/lib/track-loader'
import type { ControlTrack } from '@/lib/control-types'
import Slider from './Slider'
import VolumeControl from './VolumeControl'
import css from './player.module.css'

const SETTLE_MS = 3000 // tras soltar la barra, se espera la posición nueva antes de volver a la real

interface Props {
  track: ControlTrack | null
  state: LoadState | undefined
  isPlaying: boolean
  time: number
  duration: number
  volume?: number // sin valor no se muestra (un computador con la versión anterior)
  disabled?: boolean
  onPlayPause: () => void
  onPrev: () => void
  onNext: () => void
  onSeek: (time: number) => void
  onVolume: (value: number) => void
}

/** Canción actual. Es igual en el computador y en el celular. */
export default function NowBar({
  track, state, isPlaying, time, duration, volume, disabled = false,
  onPlayPause, onPrev, onNext, onSeek, onVolume,
}: Props) {
  const ready = state?.status === 'ready'
  // Al soltar la barra se muestra el punto elegido hasta que la canción llegue ahí.
  const [aimed, setAimed] = useState<number | null>(null)
  const [lastTime, setLastTime] = useState(time)
  if (time !== lastTime) {
    setLastTime(time)
    if (aimed !== null && Math.abs(time - aimed) < 1.5) setAimed(null)
  }
  useEffect(() => {
    if (aimed === null) return
    const timer = setTimeout(() => setAimed(null), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [aimed])
  const [dragging, setDragging] = useState<number | null>(null)
  const shown = dragging ?? aimed ?? time

  return (
    <section className={css.now} aria-label="Canción actual">
      <div className={css.nowMain}>
        <div className={css.nowText}>
          <p className={css.nowName}>{track?.name ?? 'Elige una canción'}</p>
          {track && !ready && <p className={css.nowTime}>Cargando {percent(state)} %</p>}
        </div>
        <div className={css.transport}>
          <button type="button" onClick={onPrev} disabled={disabled || !track} aria-label="Volver al inicio o canción anterior" title="Al inicio; si recién empieza, la anterior">
            <SkipBack size={28} fill="currentColor" />
          </button>
          <button type="button" className={css.play} onClick={onPlayPause} disabled={disabled || !ready} aria-label={isPlaying ? 'Pausar' : 'Reproducir'}>
            {isPlaying ? <Pause size={36} fill="currentColor" /> : <Play size={36} fill="currentColor" />}
          </button>
          <button type="button" onClick={onNext} disabled={disabled || !track} aria-label="Canción siguiente" title="Canción siguiente">
            <SkipForward size={28} fill="currentColor" />
          </button>
        </div>
      </div>
      <div className={css.seek}>
        <span>{formatTime(shown)}</span>
        <Slider
          value={shown} max={duration || 1} step={5}
          label="Ir a otra parte de la canción" valueText={`${formatTime(shown)} de ${formatTime(duration)}`}
          disabled={disabled || !ready || !duration}
          onChange={setDragging}
          onCommit={value => { setDragging(null); setAimed(value); onSeek(value) }}
        />
        <span>{formatTime(duration)}</span>
      </div>
      {typeof volume === 'number' && <VolumeControl value={volume} disabled={disabled} onChange={onVolume} />}
    </section>
  )
}
