import { useCallback, useEffect, useRef, useState } from 'react'

interface Options {
  id: string | null
  src: string | undefined // blob: local. Solo existe si la pista completa está en este equipo
  playing: boolean
  gain: number // de 0 a 1: perilla de volumen por igualación de la pista
  onEnded: () => void
  onBlocked: () => void
  onBroken: () => void
}

/** Reproduce la pista actual. Nunca usa la red. */
const RAMP_MS = 250 // un cambio de volumen se hace gradual, sin saltos bruscos

export function useAudio({ id, src, playing, gain, onEnded, onBlocked, onBroken }: Options) {
  const ref = useRef<HTMLAudioElement>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const audio = ref.current
    if (!audio) return
    if (src) audio.src = src
    else { audio.pause(); audio.removeAttribute('src') }
    audio.load()
  }, [id, src])

  useEffect(() => {
    const audio = ref.current
    if (!audio || !src) return
    if (!playing) { audio.pause(); return }
    audio.play().catch((e: DOMException) => { if (e.name === 'NotAllowedError') onBlocked() })
  }, [playing, id, src, onBlocked])

  useEffect(() => {
    const audio = ref.current
    if (!audio) return
    const target = Math.min(1, Math.max(0, gain))
    const from = audio.volume
    if (audio.paused || Math.abs(target - from) < 0.002) { audio.volume = target; return }
    const start = performance.now()
    const timer = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / RAMP_MS)
      audio.volume = from + (target - from) * t
      if (t === 1) clearInterval(timer)
    }, 16)
    return () => { clearInterval(timer); audio.volume = target }
  }, [gain])

  const seek = useCallback((to: number) => {
    const audio = ref.current
    if (!audio?.src || !Number.isFinite(to)) return
    const end = Number.isFinite(audio.duration) ? audio.duration : to
    audio.currentTime = Math.min(Math.max(0, to), Math.max(0, end - 0.25))
    setTime(audio.currentTime)
  }, [])

  const props = {
    ref,
    preload: 'auto' as const,
    onEmptied: () => { setTime(0); setDuration(0) },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLAudioElement>) => setTime(e.currentTarget.currentTime),
    onDurationChange: (e: React.SyntheticEvent<HTMLAudioElement>) => setDuration(e.currentTarget.duration || 0),
    onEnded,
    onError: () => { if (src) onBroken() },
  }
  return { props, time, duration, seek }
}
