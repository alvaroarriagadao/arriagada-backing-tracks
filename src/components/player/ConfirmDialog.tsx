'use client'

import { useEffect, useRef } from 'react'
import css from './player.module.css'

interface Props {
  title: string
  children: React.ReactNode
  confirm: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Pregunta antes de una acción. Con Esc o "Cancelar" no pasa nada. */
export default function ConfirmDialog({ title, children, confirm, danger = false, busy = false, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className={css.dialog} onClose={onClose} onCancel={e => { if (busy) e.preventDefault() }} aria-labelledby="confirmar-titulo">
      <h2 id="confirmar-titulo">{title}</h2>
      <div className={css.dialogText}>{children}</div>
      <div className={css.dialogButtons}>
        {/* El foco parte en "Cancelar": un Enter por error no borra nada. */}
        <button type="button" autoFocus onClick={() => ref.current?.close()} disabled={busy}>Cancelar</button>
        <button type="button" className={danger ? css.danger : css.primary} onClick={onConfirm} disabled={busy}>
          {busy ? 'Un momento' : confirm}
        </button>
      </div>
    </dialog>
  )
}
