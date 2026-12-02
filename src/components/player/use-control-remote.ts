import { useCallback, useEffect, useRef, useState } from 'react'
import { COMMAND_MS, type Action, type Command, type HostMessage, type RemoteMessage } from '@/lib/control-types'
import { DeviceLink, callControl, syncControl, type LinkStatus } from '@/lib/device-link'

const RETRY_MS = 900 // sin respuesta directa: la misma orden también va por internet
const FAILED_MS = 8000
const VOLUME_MS = 90 // al arrastrar el volumen, se manda como máximo una orden cada tanto

export type RemoteStatus = LinkStatus | 'unpaired' | 'missing'

/** El celular: muestra el estado del computador y le envía órdenes. */
export function useControlRemote() {
  const [status, setStatus] = useState<RemoteStatus>('connecting')
  const [state, setState] = useState<HostMessage | null>(null)
  const [pending, setPending] = useState<Command[]>([])
  const [failed, setFailed] = useState(false)
  const [session, setSession] = useState(0) // cambia al vincularse para volver a conectar
  const device = useRef<DeviceLink<RemoteMessage, HostMessage> | null>(null)
  const commands = useRef<Command[]>([])
  const clock = useRef<number | null>(null) // diferencia con el reloj del computador
  const volumeTimer = useRef<{ last: number; timer?: ReturnType<typeof setTimeout> }>({ last: 0 })

  const update = useCallback((next: Command[]) => { commands.current = next; setPending(next) }, [])

  useEffect(() => {
    const current = new DeviceLink<RemoteMessage, HostMessage>({
      side: 'remote',
      sync: doc => syncControl('remote', { action: 'sync', doc }),
      payload: () => ({ commands: commands.current }),
      onStatus: setStatus,
      onDenied: reason => setStatus(reason === 'missing' ? 'missing' : 'unpaired'),
      onMessage: (message, { now, fresh }) => {
        if (!Array.isArray(message?.tracks)) return
        if (fresh) {
          // El mensaje que menos tardó da la mejor estimación.
          const offset = now - Date.now()
          clock.current = clock.current === null ? offset : Math.max(clock.current, offset)
        }
        setState(message)
        if (commands.current.some(c => message.done.includes(c.key))) {
          update(commands.current.filter(c => !message.done.includes(c.key)))
        }
      },
    })
    device.current = current
    current.start()
    return () => { device.current = null; current.stop() }
  }, [session, update])

  useEffect(() => {
    if (!failed) return
    const timer = setTimeout(() => setFailed(false), FAILED_MS)
    return () => clearTimeout(timer)
  }, [failed])

  const send = useCallback((action: Action) => {
    if (clock.current === null) return
    const key = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(36)).join('')
    const isPending = () => commands.current.some(c => c.key === key)
    setFailed(false)
    // Del volumen basta la última orden: las anteriores sin confirmar se reemplazan.
    const kept = action.type === 'volume' ? commands.current.filter(c => c.action.type !== 'volume') : commands.current
    update([...kept, { key, at: Date.now() + clock.current, action }])
    device.current?.touch()
    setTimeout(() => { if (isPending()) device.current?.touchInternet() }, RETRY_MS)
    setTimeout(() => {
      if (!isPending()) return
      update(commands.current.filter(c => c.key !== key))
      setFailed(true)
      device.current?.touch()
    }, COMMAND_MS)
  }, [update])

  const setVolume = useCallback((value: number) => {
    const slot = volumeTimer.current
    clearTimeout(slot.timer)
    const wait = VOLUME_MS - (Date.now() - slot.last)
    const fire = () => { slot.last = Date.now(); send({ type: 'volume', value }) }
    if (wait <= 0) fire()
    else slot.timer = setTimeout(fire, wait)
  }, [send])

  const pair = useCallback(async (code: string): Promise<string | null> => {
    try {
      const res = await callControl('remote', { action: 'pair', code })
      if (res.status === 429) return 'Demasiados intentos. Espera 15 minutos.'
      if (res.status === 401) return 'El código no sirve o ya venció. Crea otro en el computador.'
      if (res.status === 503) return 'Falta activar la conexión con el celular en Vercel.'
      if (!res.ok) return 'No se pudo conectar. Inténtalo de nuevo.'
    } catch { return 'No hay internet. Se necesita solo para conectar el celular.' }
    clock.current = null
    update([])
    setState(null)
    setStatus('connecting')
    setSession(s => s + 1)
    return null
  }, [update])

  return { status, state, pending, failed, send, setVolume, pair }
}
