'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

const FADE_MS = 1200 // igual que la transición de opacidad de .video en player.module.css
const REDUCED = '(prefers-reduced-motion: reduce)'
const onReduced = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

type Layer = { src: string; shown: boolean }

interface Props {
  src: string | null // video ya descargado en este equipo; null: se ve la imagen fija
  className?: string
  onBroken?: (src: string) => void
}

/** Fondo animado. Al cambiar de video, el nuevo aparece encima con un fundido. */
export default function Backdrop({ src, className, onBroken }: Props) {
  const [layers, setLayers] = useState<Layer[]>([])
  const reduced = useSyncExternalStore(onReduced, () => window.matchMedia(REDUCED).matches, () => true)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  // Si llega otro mientras uno carga, el que cargaba se descarta. El que se ve, se queda.
  const [lastSrc, setLastSrc] = useState<string | null>(null)
  if (src && src !== lastSrc) {
    setLastSrc(src)
    setLayers(prev => [...prev.filter(l => l.shown && l.src !== src), { src, shown: false }])
  }

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const reveal = (layer: string) => {
    setLayers(prev => prev.map(l => (l.src === layer ? { ...l, shown: true } : l)))
    // Cuando termina el fundido, se quitan los de abajo para no gastar en videos que no se ven.
    timers.current.push(setTimeout(() => {
      setLayers(prev => {
        const at = prev.findIndex(l => l.src === layer)
        return at < 0 ? prev : prev.slice(at)
      })
    }, FADE_MS + 100))
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen fija mientras carga el primer video */}
      <img className={className} src="/songs/video/poster.jpg" alt="" aria-hidden />
      {layers.map(layer => (
        <video
          key={layer.src}
          className={className}
          src={layer.src}
          style={{ opacity: layer.shown ? 1 : 0 }}
          muted loop playsInline preload="auto" autoPlay={!reduced}
          disablePictureInPicture disableRemotePlayback aria-hidden tabIndex={-1}
          onLoadedData={e => {
            if (!reduced) e.currentTarget.play().catch(() => { /* ahorro de batería: queda el primer cuadro */ })
            reveal(layer.src)
          }}
          onError={() => {
            setLayers(prev => prev.filter(l => l.src !== layer.src))
            onBroken?.(layer.src)
          }}
        />
      ))}
    </>
  )
}
