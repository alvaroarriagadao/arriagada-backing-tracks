import { useCallback, useEffect, useState } from 'react'
import { useWakeLock } from './use-wake-lock'

const HIDE_MS = 4000

// Pantalla completa para tocar: queda solo la animación y la pantalla no se apaga.
// El mouse y la pestaña de la lista se esconden solos y vuelven al mover el mouse, tocar la
// pantalla o usar una tecla. La lista no: solo se mueve cuando el músico la desliza.
export function useShowMode(keepVisible: boolean) {
  const [show, setShow] = useState(false)
  const [idle, setIdle] = useState(false)

  const toggle = useCallback(() => {
    setIdle(false)
    if (show) {
      setShow(false)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    } else {
      setShow(true)
      // En iPhone no existe esta función: la animación ocupa toda la ventana.
      document.documentElement.requestFullscreen?.().catch(() => {})
    }
  }, [show])

  useEffect(() => {
    if (!show) return
    const onChange = () => { if (!document.fullscreenElement) setShow(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) setShow(false) }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
    }
  }, [show])

  useEffect(() => {
    if (!show || keepVisible) return
    let timer: ReturnType<typeof setTimeout>
    let asleep = false
    const onUse = (e?: Event) => {
      // Al tocar la pantalla se espera el "click": si los controles aparecieran antes,
      // ese mismo toque podría apretar el botón que queda debajo del dedo.
      const touch = e instanceof PointerEvent && e.pointerType === 'touch' && e.type !== 'click'
      if (asleep && touch) return
      asleep = false
      setIdle(false)
      clearTimeout(timer)
      timer = setTimeout(() => { asleep = true; setIdle(true) }, HIDE_MS)
    }
    onUse()
    const events = ['pointermove', 'pointerdown', 'click', 'keydown', 'focusin'] as const
    events.forEach(name => window.addEventListener(name, onUse))
    return () => {
      clearTimeout(timer)
      events.forEach(name => window.removeEventListener(name, onUse))
    }
  }, [show, keepVisible])

  useWakeLock(show)

  return { show, idle: show && idle && !keepVisible, toggle }
}
