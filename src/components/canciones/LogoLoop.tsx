'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'

const onMedia = (query: string) => (cb: () => void) => {
  const mq = window.matchMedia(query)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const SMALL = '(max-width: 1023px)'
const REDUCED = '(prefers-reduced-motion: reduce)'
const onSmall = onMedia(SMALL)
const onReduced = onMedia(REDUCED)

interface Props {
  className?: string
  smallOnly?: boolean // solo en celular y tablet: en computador ni se descarga
  src?: string | null // video ya descargado; null: todavía no está, se ve la imagen fija
}

// Logo animado con rayos. Se reproduce solo mientras está a la vista, y con
// "reducir movimiento" activado se queda en la imagen fija.
export default function LogoLoop({ className, smallOnly = false, src }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const small = useSyncExternalStore(onSmall, () => window.matchMedia(SMALL).matches, () => null)
  const reduced = useSyncExternalStore(onReduced, () => window.matchMedia(REDUCED).matches, () => true)
  const mounted = small !== null && (small || !smallOnly)

  useEffect(() => {
    const video = ref.current
    if (!video || reduced || src === null) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => { /* ahorro de batería: queda la imagen fija */ })
      else video.pause()
    })
    observer.observe(video)
    return () => { observer.disconnect(); video.pause() }
  }, [mounted, small, reduced, src])

  if (!mounted) return null

  return (
    <video
      key={src !== undefined ? 'local' : small ? 'small' : 'large'}
      ref={ref}
      className={className}
      src={src !== undefined ? src ?? undefined : small ? '/songs/video/rayos-720.mp4' : '/songs/video/rayos-1080.mp4'}
      poster="/songs/video/poster.jpg"
      muted
      loop
      playsInline
      preload="none"
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden
      tabIndex={-1}
    />
  )
}
