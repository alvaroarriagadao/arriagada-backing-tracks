'use client'

import { useEffect, useRef, useState } from 'react'
import { RESTART_AFTER_S, neighbor } from '@/lib/navigate'
import NowBar from './NowBar'
import TrackList from './TrackList'
import { useControlRemote } from './use-control-remote'
import { useWakeLock } from './use-wake-lock'
import css from './player.module.css'

const CODE_LENGTH = 6
const clean = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)

function PairForm({ onPair }: { onPair: (code: string) => Promise<string | null> }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <form
      className={css.pairForm}
      onSubmit={async e => {
        e.preventDefault()
        setBusy(true)
        setError(await onPair(code))
        setBusy(false)
      }}
    >
      <h1>Conecta tu celular</h1>
      <p>En el computador, aprieta &quot;Celular&quot; y crea un código.</p>
      <label htmlFor="codigo">Código de 6 caracteres</label>
      <input
        id="codigo" value={code} onChange={e => setCode(clean(e.target.value))}
        autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go"
      />
      {error && <p className={css.dialogError} role="alert">{error}</p>}
      <button type="submit" className={css.primary} disabled={busy || code.length < CODE_LENGTH}>
        {busy ? 'Conectando' : 'Conectar'}
      </button>
    </form>
  )
}

export default function RemoteControl() {
  const { status, state, pending, failed, send, setVolume, pair } = useControlRemote()
  const [scanError, setScanError] = useState<string | null>(null)
  const [newCode, setNewCode] = useState(false) // pidió escribir otro código
  const scanned = useRef(false)

  // El QR trae el código después de #, que no se envía al abrir la página.
  useEffect(() => {
    const readCode = () => {
      const code = clean(location.hash.slice(1))
      if (code.length !== CODE_LENGTH) return
      history.replaceState(null, '', location.pathname)
      void pair(code).then(error => { setScanError(error); setNewCode(!!error) })
    }
    if (!scanned.current) { scanned.current = true; readCode() }
    window.addEventListener('hashchange', readCode)
    return () => window.removeEventListener('hashchange', readCode)
  }, [pair])

  const connected = status === 'direct' || status === 'internet'
  useWakeLock(connected)

  if (status === 'unpaired' || status === 'missing' || (newCode && !connected)) {
    return (
      <main className={css.remote} data-pairing>
        {scanError && <p className={css.dialogError} role="alert">{scanError}</p>}
        {status === 'missing'
          ? <p>Falta activar la conexión con el celular en Vercel.</p>
          : <PairForm onPair={async code => {
              setScanError(null)
              const error = await pair(code)
              if (!error) setNewCode(false)
              return error
            }} />}
      </main>
    )
  }

  // Mientras llega la respuesta, se muestra el orden que se acaba de elegir.
  const order = pending.findLast(c => c.action.type === 'order')?.action
  const ids = order?.type === 'order' ? order.ids : null
  const tracks = state?.tracks ?? []
  const shown = ids ? [...tracks].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : tracks

  const current = tracks.find(t => t.id === state?.currentId) ?? null
  const playing = !!state?.playing
  const waiting = pending.some(c => c.action.type !== 'order')

  const message = !connected
    ? (status === 'connecting' ? 'Buscando el computador' : 'Sin conexión con el computador. La música no se corta.')
    : failed ? 'El computador no confirmó. Revisa si la orden llegó antes de repetirla.'
    : state?.needsClick ? 'Haz un clic en el computador para activar el sonido.'
    : waiting ? 'Enviando'
    : status === 'direct' ? 'Conectado directo por wifi' : 'Conectado por internet'
  const tone = connected && !failed && !state?.needsClick ? 'ok' : 'warn'

  return (
    <main className={css.remote}>
      <p className={css.remoteStatus} data-tone={tone} role="status">{message}</p>
      {status === 'lost' && (
        <button type="button" className={css.newCode} onClick={() => setNewCode(true)}>Usar otro código</button>
      )}
      <div className={css.listScroll}>
        {state && (
          <TrackList
            tracks={shown} currentId={state.currentId} isPlaying={playing} items={state.items}
            disabled={!connected}
            onPlay={id => send(id === state.currentId && playing ? { type: 'pause' } : { type: 'play', id })}
            onReorder={next => send({ type: 'order', ids: next })}
          />
        )}
      </div>
      <NowBar
        track={current}
        state={current ? state?.items[current.id] : undefined}
        isPlaying={playing} time={state?.time ?? 0} duration={state?.duration ?? 0}
        volume={state?.volume}
        disabled={!connected}
        onVolume={setVolume}
        onPlayPause={() => { if (current) send(playing ? { type: 'pause' } : { type: 'play', id: current.id }) }}
        onPrev={() => {
          if ((state?.time ?? 0) > RESTART_AFTER_S) { send({ type: 'seek', time: 0 }); return }
          const id = neighbor(tracks.map(t => t.id), state?.currentId ?? null, -1)
          if (id) send(playing ? { type: 'play', id } : { type: 'select', id })
        }}
        onNext={() => {
          const id = neighbor(tracks.map(t => t.id), state?.currentId ?? null, 1)
          if (id) send(playing ? { type: 'play', id } : { type: 'select', id })
        }}
        onSeek={time => send({ type: 'seek', time })}
      />
    </main>
  )
}
