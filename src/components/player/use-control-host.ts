import { useCallback, useEffect, useRef, useState } from 'react'
import { COMMAND_MS, type Action, type HostMessage, type PlayerState, type RemoteMessage } from '@/lib/control-types'
import { DeviceLink, callControl, syncControl, type LinkStatus } from '@/lib/device-link'

const KEY = 'aa-control'
const HOURS_12 = 12 * 60 * 60 * 1000
// Margen para la demora del envío y la diferencia estimada entre los dos relojes.
const MAX_AGE = COMMAND_MS + 2000
// Se recuerdan por tiempo y no por cantidad: arrastrar el volumen manda muchas órdenes seguidas.
const DONE_MS = 20_000

export type HostStatus = LinkStatus | 'off' | 'session' | 'missing'
export type CodeResult = { code: string } | { error: string }

function readLink() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return typeof saved?.link === 'string' && saved.until > Date.now() ? saved.link as string : null
  } catch { return null }
}
function saveLink(link: string | null) {
  try {
    if (link) localStorage.setItem(KEY, JSON.stringify({ link, until: Date.now() + HOURS_12 }))
    else localStorage.removeItem(KEY)
  } catch { /* sin almacenamiento: dura hasta recargar */ }
}

/** El computador: muestra su estado al celular y recibe sus órdenes. */
export function useControlHost(getState: () => PlayerState, onAction: (action: Action) => void) {
  const [link, setLink] = useState<string | null>(null)
  const [status, setStatus] = useState<HostStatus>('off')
  const device = useRef<DeviceLink<HostMessage, RemoteMessage> | null>(null)
  const handlers = useRef({ getState, onAction })
  useEffect(() => { handlers.current = { getState, onAction } }, [getState, onAction])

  // Al recargar el computador, el celular sigue vinculado.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setLink(readLink()) }, [])

  useEffect(() => {
    if (!link) return
    const done: string[] = []
    const doneAt = new Map<string, number>()
    const current = new DeviceLink<HostMessage, RemoteMessage>({
      side: 'host',
      sync: doc => syncControl('host', { action: 'sync', link, doc }),
      payload: () => ({ ...handlers.current.getState(), done }),
      onStatus: setStatus,
      onDenied: reason => setStatus(reason === 'missing' ? 'missing' : 'session'),
      onMessage: (message, { fresh }) => {
        if (!fresh || !Array.isArray(message?.commands)) return
        const pending = message.commands.filter(c => !done.includes(c.key) && Math.abs(Date.now() - c.at) <= MAX_AGE)
        if (!pending.length) return
        const now = Date.now()
        for (const command of pending) {
          done.push(command.key)
          doneAt.set(command.key, now)
          handlers.current.onAction(command.action)
        }
        while (done.length && now - (doneAt.get(done[0]) ?? 0) > DONE_MS) doneAt.delete(done.shift()!)
        // Se responde después de que React aplique el cambio.
        setTimeout(() => current.touch(), 0)
      },
    })
    device.current = current
    current.start()
    return () => { device.current = null; current.stop() }
  }, [link])

  const touch = useCallback(() => device.current?.touch(), [])

  const disconnect = useCallback(() => {
    setLink(old => {
      if (old) void callControl('host', { action: 'close', link: old }).catch(() => {})
      return null
    })
    saveLink(null)
    setStatus('off')
  }, [])

  /** Crea un código nuevo. El celular que estaba vinculado deja de funcionar. */
  const createCode = useCallback(async (): Promise<CodeResult> => {
    try {
      const res = await callControl('host', { action: 'code' })
      if (res.status === 401) return { error: 'Tu sesión venció. Entra de nuevo y vuelve a intentarlo.' }
      if (res.status === 503) return { error: 'Falta activar la conexión con el celular en Vercel.' }
      if (!res.ok) return { error: 'No se pudo crear el código. Inténtalo de nuevo.' }
      const next = await res.json() as { link: string; code: string }
      disconnect()
      saveLink(next.link)
      setLink(next.link)
      setStatus('connecting')
      return { code: next.code }
    } catch { return { error: 'No hay internet. Se necesita solo para conectar el celular.' } }
  }, [disconnect])

  return { status, touch, createCode, disconnect }
}
