'use client'

import { useEffect, useRef, useState } from 'react'
import { formatTime } from '@/lib/format-time'
import css from './canciones.module.css'

interface Props {
  peaks: number[]
  duration: number
  time: number
  a: number | null
  b: number | null
  onSeek: (seconds: number) => void
}

const COLORS = { pending: '#5a5e67', played: '#e6e8eb', loop: '#f2b544', loopPending: '#8a6a2e' }

export default function Waveform({ peaks, duration, time, a, b, onSeek }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hover, setHover] = useState<number | null>(null)
  const [drag, setDrag] = useState<number | null>(null)

  const shown = drag ?? time

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !size.w) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    ctx.scale(dpr, dpr)

    const step = 4
    const bars = Math.max(1, Math.floor(size.w / step))
    for (let i = 0; i < bars; i++) {
      const from = Math.floor((i * peaks.length) / bars)
      const to = Math.max(from + 1, Math.floor(((i + 1) * peaks.length) / bars))
      const peak = Math.max(...peaks.slice(from, to)) / 100
      const at = (i / bars) * duration
      const inLoop = a !== null && at >= a && (b === null ? at <= Math.max(a, shown) : at <= b)
      const played = at <= shown
      ctx.fillStyle = inLoop
        ? (played ? COLORS.loop : COLORS.loopPending)
        : (played ? COLORS.played : COLORS.pending)
      const h = Math.max(3, peak * size.h)
      ctx.fillRect(i * step, (size.h - h) / 2, step - 1.5, h)
    }
  }, [peaks, duration, shown, a, b, size])

  const timeAt = (clientX: number) => {
    const rect = boxRef.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * duration
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const jump: Record<string, number> = {
      ArrowLeft: time - 5, ArrowDown: time - 5, ArrowRight: time + 5, ArrowUp: time + 5,
      PageDown: time - 30, PageUp: time + 30, Home: 0, End: duration - 1,
    }
    if (!(e.key in jump)) return
    e.preventDefault()
    e.stopPropagation()
    onSeek(jump[e.key])
  }

  const pct = (seconds: number) => `${(seconds / duration) * 100}%`
  const bubble = drag ?? hover
  const every = size.w < 600 ? 60 : 30
  const ticks = Array.from({ length: Math.floor(duration / every) + 1 }, (_, i) => i * every)

  return (
    <div className={css.waveWrap}>
      <div
        ref={boxRef}
        className={css.wave}
        role="slider"
        tabIndex={0}
        aria-label="Posición en la canción"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${formatTime(shown)} de ${formatTime(duration)}`}
        onKeyDown={onKeyDown}
        onPointerDown={e => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setDrag(timeAt(e.clientX))
        }}
        onPointerMove={e => {
          if (drag !== null) setDrag(timeAt(e.clientX))
          else if (e.pointerType === 'mouse') setHover(timeAt(e.clientX))
        }}
        onPointerUp={e => {
          if (drag === null) return
          onSeek(timeAt(e.clientX))
          setDrag(null)
          setHover(null)
        }}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => setHover(null)}
      >
        <canvas ref={canvasRef} className={css.waveCanvas} />
        {a !== null && <span className={css.waveMark} style={{ left: pct(a) }}>A</span>}
        {b !== null && <span className={`${css.waveMark} ${css.waveMarkEnd}`} style={{ left: pct(b) }}>B</span>}
        {hover !== null && drag === null && <span className={css.waveGhost} style={{ left: pct(hover) }} />}
        <span className={css.waveHead} style={{ left: pct(shown) }} />
        {bubble !== null && (
          <span
            className={css.waveBubble}
            style={{ left: `clamp(34px, ${pct(bubble)}, calc(100% - 34px))` }}
          >
            {formatTime(bubble)}
          </span>
        )}
      </div>
      <div className={css.ticks} aria-hidden="true">
        {ticks.filter(t => duration - t > every / 4).map(t => (
          <span key={t} style={{ left: pct(t) }} data-first={t === 0 || undefined}>{formatTime(t)}</span>
        ))}
      </div>
    </div>
  )
}
