import { useCallback, useEffect, useRef, useState } from 'react'

interface Options {
  id: string | null
  src: string | undefined // blob: local. Solo existe si la pista completa está en este equipo
  playing: boolean
  onEnded: () => void
  onBlocked: () => void
  onBroken: () => void
}

/** Reproduce la pista actual. Nunca usa la red. */
export function useAudio({ id, src, playing, onEnded, onBlocked, onBroken }: Options) {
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

  const restart = useCallback(() => {
    if (ref.current?.src) ref.current.currentTime = 0
    setTime(0)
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
  return { props, time, duration, restart }
}
