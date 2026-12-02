'use client'

import { useEffect, useRef, useState } from 'react'
import { upload } from '@vercel/blob/client'
import { AlertTriangle, Check, FileAudio, Upload, X } from 'lucide-react'
import { measureLoudness } from '@/lib/loudness'
import { TARGET_LUFS } from '@/lib/levels'
import { levelTrack, needsBoost, stepText, type Leveled } from '@/lib/leveler'
import type { Track } from '@/types/track'
import { fromServer, type ServerTrack } from './uploaded-tracks'
import css from './player.module.css'

const MB = 1024 * 1024
const MAX_MB = 300
const FORMATS = ['mp3', 'wav', 'm4a', 'flac']

type Item = {
  key: string
  file: File
  format: string
  name: string
  artist: string
  status: 'pending' | 'measuring' | 'leveling' | 'uploading' | 'saving' | 'done' | 'error'
  progress: number
  lufs?: number | null
  levelText?: string
  leveled?: Leveled | null // null: no se pudo igualar y se subió tal cual
  error?: string
  retry: boolean // false: el archivo no sirve (formato o tamaño), no se puede reintentar
}

const cleanName = (file: string) => file.replace(/\.[^.]+$/, '').replace(/^\d+\s*[-–_.]?\s*/, '').replace(/_+/g, ' ').trim()
const formatOf = (file: File) => file.name.split('.').pop()?.toLowerCase() ?? ''
const decimal = (n: number) => n.toLocaleString('es-CL', { maximumFractionDigits: 1 })
const canSend = (item: Item) => item.status === 'pending' || (item.status === 'error' && item.retry)

interface Props {
  onAdded: (track: Track) => void
  onClose: () => void
}

/** Subir backing tracks. Quedan privados: solo se escuchan con la contraseña. */
export default function UploadDialog({ onAdded, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => { ref.current?.showModal() }, [])

  const change = (key: string, patch: Partial<Item>) =>
    setItems(prev => prev.map(item => (item.key === key ? { ...item, ...patch } : item)))

  const add = (files: FileList | null) => {
    if (!files) return
    const next = Array.from(files).map((file): Item => {
      const format = formatOf(file)
      const error = !FORMATS.includes(format) ? 'Este formato no se puede usar. Elige un MP3, WAV, M4A o FLAC.'
        : file.size > MAX_MB * MB ? `Pesa más de ${MAX_MB} MB.` : undefined
      return {
        key: crypto.randomUUID(), file, format, name: cleanName(file.name), artist: '',
        status: error ? 'error' : 'pending', progress: 0, error, retry: !error,
      }
    })
    setItems(prev => [...prev, ...next])
  }

  const send = async (item: Item) => {
    // 1. Volumen, con el archivo que está en este equipo. Si no se puede, se mide después.
    change(item.key, { status: 'measuring', error: undefined })
    let lufs = await measureLoudness(item.file).then(r => r.lufs, () => null)
    change(item.key, { lufs })

    // Si suena más baja que el resto, se sube una copia nivelada (con un limitador suave).
    let file: Blob = item.file
    let format = item.format
    if (needsBoost(lufs)) {
      change(item.key, { status: 'leveling', levelText: stepText('decode') })
      const leveled = await levelTrack(item.file, lufs!, (step, progress) => change(item.key, { levelText: stepText(step, progress) }))
        .catch(() => null)
      change(item.key, { leveled })
      if (leveled) { file = leveled.file; format = 'mp3'; lufs = leveled.lufs }
    }
    change(item.key, { status: 'uploading', progress: 0 })

    // 2. Archivo, directo a la tienda privada.
    const safe = (item.name || 'pista').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(0, 60)
    let finished = false
    const blob = await upload(`pistas/archivos/${safe}.${format}`, file, {
      access: 'private',
      handleUploadUrl: '/api/pistas/subir',
      contentType: file === item.file && item.file.type ? item.file.type : `audio/${format === 'mp3' ? 'mpeg' : format}`,
      multipart: file.size > 20 * MB,
      onUploadProgress: ({ percentage }) => { if (!finished) change(item.key, { progress: Math.min(99, Math.round(percentage)) }) },
    })
    finished = true

    // 3. Datos de la pista.
    change(item.key, { status: 'saving', progress: 100 })
    const res = await fetch('/api/pistas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: crypto.randomUUID(), url: blob.url, name: item.name.trim() || cleanName(item.file.name),
        artist: item.artist.trim(), format, lufs,
      }),
    })
    if (!res.ok) throw new Error(res.status === 503 ? 'missing' : 'save')
    const { track } = await res.json() as { track: ServerTrack }
    change(item.key, { status: 'done' })
    onAdded(fromServer(track))
  }

  const sendAll = async () => {
    setBusy(true)
    setProblem(null)
    for (const item of items.filter(canSend)) {
      try { await send(item) } catch (error) {
        const message = error instanceof Error ? error.message : ''
        const missing = message === 'missing' || message.includes('503')
        if (missing) setProblem('Falta activar el almacenamiento privado en Vercel.')
        change(item.key, { status: 'error', error: missing ? 'No se subió.' : 'No se pudo subir. Revisa internet e inténtalo de nuevo.' })
      }
    }
    setBusy(false)
  }

  const waiting = items.filter(canSend).length
  const allDone = items.length > 0 && items.every(i => i.status === 'done')

  return (
    <dialog
      ref={ref}
      className={`${css.dialog} ${css.uploadDialog}`}
      onClose={onClose}
      onCancel={e => { if (busy) e.preventDefault() }}
      aria-labelledby="subir-titulo"
    >
      <h2 id="subir-titulo">Subir backing tracks</h2>
      <p className={css.dialogText}>
        Quedan privados, como los demás: solo se escuchan con tu contraseña. Al subirlos se mide su volumen; si alguno suena más bajo, se sube una copia nivelada.
      </p>

      <button
        type="button"
        className={css.dropZone}
        data-dragging={dragging || undefined}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); if (!busy) add(e.dataTransfer.files) }}
      >
        <Upload size={30} aria-hidden />
        <strong>Elegir archivos</strong>
        <span>o arrástralos aquí. MP3, WAV, M4A o FLAC, hasta {MAX_MB} MB.</span>
      </button>
      <input
        ref={input} type="file" accept=".mp3,.wav,.m4a,.flac,audio/*" multiple hidden
        onChange={e => { add(e.target.files); e.target.value = '' }}
      />

      {items.length > 0 && (
        <ul className={css.uploads}>
          {items.map(item => {
            const quiet = typeof item.lufs === 'number' && item.lufs < TARGET_LUFS - 1
            return (
              <li key={item.key} data-status={item.status}>
                <FileAudio size={24} aria-hidden className={css.uploadIcon} />
                <div className={css.uploadMain}>
                  {canSend(item) && !busy ? (
                    <div className={css.uploadFields}>
                      <input aria-label="Nombre de la canción" value={item.name} onChange={e => change(item.key, { name: e.target.value })} />
                      <input aria-label="Artista (opcional)" placeholder="Artista (opcional)" value={item.artist} onChange={e => change(item.key, { artist: e.target.value })} />
                    </div>
                  ) : (
                    <p className={css.uploadName}>{item.name}{item.artist && <span>, {item.artist}</span>}</p>
                  )}
                  <p className={css.uploadState}>
                    {item.status === 'pending' && `${decimal(item.file.size / MB)} MB, lista para subir`}
                    {item.status === 'measuring' && 'Midiendo el volumen'}
                    {item.status === 'leveling' && item.levelText}
                    {item.status === 'uploading' && `Subiendo ${item.progress} %`}
                    {item.status === 'saving' && 'Guardando'}
                    {item.status === 'done' && <><Check size={18} aria-hidden /> Subida y agregada al set list</>}
                    {item.status === 'error' && item.error}
                  </p>
                  {(item.status === 'uploading' || item.status === 'saving') && (
                    <div className={css.uploadBar} aria-hidden><span style={{ transform: `scaleX(${item.progress / 100})` }} /></div>
                  )}
                  {item.leveled ? (
                    <p className={css.uploadLevel} data-quiet={item.leveled.capped || undefined}>
                      {item.leveled.capped && <AlertTriangle size={16} aria-hidden />}
                      {item.leveled.capped
                        ? `Sonaba muy baja: se subió ${decimal(item.leveled.gainDb)} dB, lo máximo sin aplastar los golpes. Sigue ${decimal(TARGET_LUFS - item.leveled.lufs)} dB más baja que el resto.`
                        : `Sonaba más baja: se subió ${decimal(item.leveled.gainDb)} dB con un limitador suave y ahora está pareja con las demás.`}
                    </p>
                  ) : item.leveled === null ? (
                    <p className={css.uploadLevel} data-quiet>
                      <AlertTriangle size={16} aria-hidden />
                      No se pudo igualar en este equipo: se subió tal cual y sonará más baja. Puedes reintentarlo con &quot;Igualar volumen&quot;.
                    </p>
                  ) : typeof item.lufs === 'number' && item.status !== 'leveling' && (item.status !== 'measuring') && (
                    <p className={css.uploadLevel} data-quiet={quiet || undefined}>
                      {quiet && <AlertTriangle size={16} aria-hidden />}
                      {quiet
                        ? `Suena ${decimal(TARGET_LUFS - item.lufs)} dB más baja que el resto: al subirla se igualará con un limitador suave.`
                        : item.lufs > TARGET_LUFS ? `Suena ${decimal(item.lufs - TARGET_LUFS)} dB más fuerte: se igualará con las demás.`
                        : 'Su volumen ya está parejo con las demás.'}
                    </p>
                  )}
                  {item.lufs === null && item.status !== 'measuring' && (
                    <p className={css.uploadLevel}>No se pudo medir aquí. Se medirá en el reproductor cuando esté en pausa.</p>
                  )}
                </div>
                {canSend(item) || (item.status === 'error' && !item.retry) ? (!busy && (
                  <button
                    type="button" className={css.uploadRemove}
                    onClick={() => setItems(prev => prev.filter(i => i.key !== item.key))}
                    aria-label={`Quitar ${item.name} de la subida`}
                  >
                    <X size={20} />
                  </button>
                )) : null}
              </li>
            )
          })}
        </ul>
      )}

      {problem && <p className={css.dialogError} role="alert">{problem}</p>}

      <div className={css.dialogButtons}>
        <button type="button" onClick={() => ref.current?.close()} disabled={busy}>{allDone ? 'Listo' : 'Cerrar'}</button>
        {waiting > 0 && (
          <button type="button" className={css.primary} onClick={sendAll} disabled={busy}>
            {busy ? 'Subiendo' : waiting === 1 ? 'Subir 1 pista' : `Subir ${waiting} pistas`}
          </button>
        )}
      </div>
    </dialog>
  )
}
