import { useRef, useState } from 'react'

const DRAG_PX = 8    // menos que esto es un clic
const ENOUGH_PX = 60 // desde aquí se esconde o se muestra al soltar

/** Desliza la lista hacia la derecha para esconderla y hacia la izquierda para mostrarla. */
export function useSlide(closed: boolean, setClosed: (closed: boolean) => void) {
  const page = useRef<HTMLElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; dx: number; width: number } | null>(null)
  const dragged = useRef(false)
  const [sliding, setSliding] = useState(false)

  const end = (apply: boolean) => {
    const current = drag.current
    if (!current) return
    drag.current = null
    setSliding(false)
    page.current?.style.removeProperty('--shift')
    if (apply && current.dx > ENOUGH_PX) setClosed(true)
    else if (apply && current.dx < -ENOUGH_PX) setClosed(false)
  }

  const dragProps = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      dragged.current = false
      if (e.button !== 0) return
      // En el título se puede arrastrar, pero sus botones siguen siendo botones.
      const button = (e.target as HTMLElement).closest('button, a')
      if (button && button !== e.currentTarget) return
      drag.current = { x: e.clientX, dx: 0, width: panel.current?.offsetWidth ?? 0 }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const current = drag.current
      if (!current) return
      current.dx = e.clientX - current.x
      if (!dragged.current && Math.abs(current.dx) < DRAG_PX) return
      if (!dragged.current) { dragged.current = true; setSliding(true) }
      const shift = Math.min(current.width, Math.max(0, (closed ? current.width : 0) + current.dx))
      page.current?.style.setProperty('--shift', `${shift}px`)
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
  }

  // El navegador también avisa un clic al soltar después de arrastrar: ese no cuenta.
  const onHandleClick = () => { if (!dragged.current) setClosed(!closed); dragged.current = false }

  return { page, panel, sliding, dragProps, onHandleClick }
}
