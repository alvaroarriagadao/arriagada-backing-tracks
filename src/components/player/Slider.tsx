'use client'

import { useRef, useState } from 'react'
import css from './player.module.css'

interface Props {
  value: number
  max: number
  step: number           // paso con las flechas del teclado
  label: string
  valueText: string
  disabled?: boolean
  className?: string
  onChange?: (value: number) => void  // mientras se arrastra
  onCommit?: (value: number) => void  // al soltar
}

/**
 * Barra propia, para que funcione igual con mouse y con el dedo: en el celular se puede
 * tocar o arrastrar desde cualquier punto, no solo desde la bolita.
 */
export default function Slider({ value, max, step, label, valueText, disabled = false, className, onChange, onCommit }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const shown = drag ?? value
  const percent = max > 0 ? Math.min(100, Math.max(0, (shown / max) * 100)) : 0

  const at = (clientX: number) => {
    const box = ref.current!.getBoundingClientRect()
    return Math.min(max, Math.max(0, ((clientX - box.left) / box.width) * max))
  }
  const move = (next: number) => { setDrag(next); onChange?.(next) }
  const finish = (next: number) => { setDrag(null); onCommit?.(next) }

  return (
    <div
      ref={ref}
      className={`${css.slider} ${className ?? ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={valueText}
      aria-disabled={disabled || undefined}
      data-dragging={drag !== null || undefined}
      style={{ '--fill': `${percent}%` } as React.CSSProperties}
      onPointerDown={e => {
        if (disabled || e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        move(at(e.clientX))
      }}
      onPointerMove={e => { if (drag !== null) move(at(e.clientX)) }}
      onPointerUp={e => { if (drag !== null) finish(at(e.clientX)) }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={e => {
        if (disabled) return
        const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step
          : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : null
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? max : delta === null ? null : Math.min(max, Math.max(0, value + delta))
        if (next === null) return
        e.preventDefault()
        onChange?.(next)
        onCommit?.(next)
      }}
    >
      <span className={css.sliderTrack} aria-hidden><span /></span>
      <span className={css.sliderThumb} aria-hidden />
    </div>
  )
}
