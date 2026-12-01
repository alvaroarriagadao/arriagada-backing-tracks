import { useCallback, useEffect, useState } from 'react'

const HIDE_MS = 4000

// Pantalla completa para tocar: la animación queda de fondo, la pantalla no se apaga
// y los controles se esconden solos hasta que se mueve el mouse, se toca o se usa una tecla.
export function useShowMode(keepControls: boolean) {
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
    if (!show || keepControls) return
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
  }, [show, keepControls])

  useEffect(() => {
    if (!show || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let closed = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const granted = await navigator.wakeLock.request('screen')
        if (closed) void granted.release()
        else lock = granted
      } catch { /* batería baja o sin permiso */ }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      closed = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [show])

  return { show, hidden: show && idle && !keepControls, toggle }
}
