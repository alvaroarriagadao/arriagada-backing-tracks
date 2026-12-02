import { Pause, Play, SkipBack } from 'lucide-react'
import { formatTime } from '@/lib/format-time'
import { percent, type LoadState } from '@/lib/track-loader'
import type { ControlTrack } from '@/lib/control-types'
import VolumeControl from './VolumeControl'
import css from './player.module.css'

interface Props {
  track: ControlTrack | null
  state: LoadState | undefined
  isPlaying: boolean
  time: number
  duration: number
  volume?: number // sin valor no se muestra (un computador con la versión anterior)
  disabled?: boolean
  onPlayPause: () => void
  onRestart: () => void
  onVolume: (value: number) => void
}

/** Canción actual. Es igual en el computador y en el celular. */
export default function NowBar({ track, state, isPlaying, time, duration, volume, disabled = false, onPlayPause, onRestart, onVolume }: Props) {
  const ready = state?.status === 'ready'
  return (
    <section className={css.now} aria-label="Canción actual">
      <div className={css.nowLine} aria-hidden>
        <span style={{ transform: `scaleX(${duration ? Math.min(1, time / duration) : 0})` }} />
      </div>
      <div className={css.nowMain}>
      <div className={css.nowText}>
        <p className={css.nowName}>{track?.name ?? 'Elige una canción'}</p>
        <p className={css.nowTime}>
          {!track ? '' : ready ? `${formatTime(time)} de ${formatTime(duration)}` : `Cargando ${percent(state)} %`}
        </p>
      </div>
      <button type="button" className={css.restart} onClick={onRestart} disabled={disabled || !ready} aria-label="Volver al inicio de la canción" title="Volver al inicio">
        <SkipBack size={28} fill="currentColor" />
      </button>
      <button type="button" className={css.play} onClick={onPlayPause} disabled={disabled || !ready} aria-label={isPlaying ? 'Pausar' : 'Reproducir'}>
        {isPlaying ? <Pause size={36} fill="currentColor" /> : <Play size={36} fill="currentColor" />}
      </button>
      </div>
      {typeof volume === 'number' && <VolumeControl value={volume} disabled={disabled} onChange={onVolume} />}
    </section>
  )
}
