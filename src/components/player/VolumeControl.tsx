'use client'

import { useEffect, useState } from 'react'
import { Minus, Plus, Volume1, Volume2, VolumeX } from 'lucide-react'
import { VOLUME_STEP } from '@/lib/levels'
import css from './player.module.css'

const SETTLE_MS = 4500 // si la orden no se confirma, la perilla vuelve al valor real

interface Props {
  value: number // de 0 a 100
  disabled?: boolean
  onChange: (value: number) => void
}

/** Volumen general. Igual en el computador y en el celular. */
export default function VolumeControl({ value, disabled = false, onChange }: Props) {
  // Mientras se mueve, se muestra lo que eligió la mano y no lo que confirmó el computador.
  const [draft, setDraft] = useState<number | null>(null)
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    if (draft === value) setDraft(null)
  }
  useEffect(() => {
    if (draft === null) return
    const timer = setTimeout(() => setDraft(null), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [draft])

  const shown = draft ?? value
  const set = (next: number) => {
    const clean = Math.round(Math.min(100, Math.max(0, next)))
    setDraft(clean)
    onChange(clean)
  }
  const Icon = shown === 0 ? VolumeX : shown < 50 ? Volume1 : Volume2

  return (
    <div className={css.volume}>
      <Icon size={22} aria-hidden className={css.volumeIcon} />
      <button type="button" onClick={() => set(shown - VOLUME_STEP)} disabled={disabled || shown <= 0} aria-label="Bajar volumen">
        <Minus size={22} />
      </button>
      <input
        type="range" min={0} max={100} step={1} value={shown} disabled={disabled}
        onChange={e => set(Number(e.target.value))}
        aria-label="Volumen" aria-valuetext={`${shown} %`}
        style={{ '--played': `${shown}%` } as React.CSSProperties}
      />
      <button type="button" onClick={() => set(shown + VOLUME_STEP)} disabled={disabled || shown >= 100} aria-label="Subir volumen">
        <Plus size={22} />
      </button>
      <span className={css.volumeValue}>{shown} %</span>
    </div>
  )
}
