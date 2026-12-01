'use client'

import { useEffect, useRef, useState } from 'react'
import { encode } from 'uqr'
import type { CodeResult, HostStatus } from './use-control-host'
import css from './player.module.css'

function Qr({ text }: { text: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: 3 })
  const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
  return (
    <svg className={css.qr} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="Código QR para conectar el celular">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}

interface Props {
  status: HostStatus
  createCode: () => Promise<CodeResult>
  onDisconnect: () => void
  onClose: () => void
}

export default function PairDialog({ status, createCode, onDisconnect, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [result, setResult] = useState<CodeResult | null>(null)
  const [busy, setBusy] = useState(false)
  const connected = status === 'direct' || status === 'internet'

  useEffect(() => { ref.current?.showModal() }, [])

  const create = async () => {
    setBusy(true)
    setResult(await createCode())
    setBusy(false)
  }

  const code = result && 'code' in result ? result.code : null

  return (
    <dialog ref={ref} className={css.dialog} onClose={onClose} aria-labelledby="titulo-celular">
      <h2 id="titulo-celular">Controlar con el celular</h2>

      {connected ? (
        <>
          <p className={css.dialogOk}>Celular conectado</p>
          <p>{status === 'direct'
            ? 'La conexión es directa por el wifi. Si se corta internet, puedes seguir usándolo.'
            : 'La conexión es por internet. Con ambos equipos en el mismo wifi, se intentará conectar directo.'}</p>
        </>
      ) : code ? (
        <div className={css.pair}>
          <Qr text={`${location.origin}/control#${code}`} />
          <div>
            <p>Escanea el QR con la cámara del celular.</p>
            <p>También puedes abrir <strong>{location.host}/control</strong> y escribir:</p>
            <p className={css.code}>{code.slice(0, 3)} {code.slice(3)}</p>
            <p>Sirve una sola vez y vence en 10 minutos.</p>
          </div>
        </div>
      ) : (
        <p>Elige, pausa y reordena las canciones desde tu celular. El sonido y la animación siguen en este computador. Para mejor respuesta, conecta ambos al mismo wifi.</p>
      )}

      {!connected && result && 'error' in result && <p className={css.dialogError} role="alert">{result.error}</p>}

      <div className={css.dialogButtons}>
        <button type="button" onClick={() => ref.current?.close()}>Cerrar</button>
        {connected
          ? <button type="button" onClick={() => { onDisconnect(); setResult(null) }}>Desconectar</button>
          : <button type="button" className={css.primary} onClick={create} disabled={busy}>
              {busy ? 'Creando código' : code ? 'Crear otro código' : 'Crear código'}
            </button>}
      </div>
    </dialog>
  )
}
