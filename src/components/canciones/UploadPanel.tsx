'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { upload } from '@vercel/blob/client'
import { X } from 'lucide-react'
import type { Song, SongDoc } from '@/data/songs'
import { readAudio, readScore } from '@/lib/prepare-upload'
import css from './upload.module.css'

type Step = 'checking' | 'password' | 'form'
type Kind = 'song' | 'doc'

interface Props {
  catalog: Song[]
  docs: SongDoc[]
  onClose: () => void
}

const MB = 1024 * 1024
const MAX_SIZE = 150 * MB

// Error con un mensaje que se le puede mostrar a la persona
class Notice extends Error {}

function nameFromFile(file: File) {
  return file.name.replace(/\.[^.]+$/, '').replace(/^[aá]lvaro arriagada\s*-\s*/i, '').trim()
}

// Algunos sistemas no informan el tipo del archivo: se deduce de la extensión
const TYPES: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', pdf: 'application/pdf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
}
const extension = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

async function send(body: Blob, name: string, type: string, onProgress: (loaded: number) => void) {
  const safe = name.normalize('NFD').replace(/[^\w.-]+/g, '-').toLowerCase().slice(-80)
  // El último aviso de avance puede llegar cuando la subida ya terminó: se ignora
  let finished = false
  try {
    const { url } = await upload(`canciones/archivos/${safe}`, body, {
      access: 'public',
      handleUploadUrl: '/api/canciones/subir',
      contentType: type,
      multipart: body.size > 20 * MB,
      onUploadProgress: ({ loaded }) => { if (!finished) onProgress(loaded) },
    })
    return url
  } finally {
    finished = true
  }
}

export default function UploadPanel({ catalog, docs, onClose }: Props) {
  const router = useRouter()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const songNames = [...new Set(catalog.map(s => s.name))]
  const mine = [
    ...catalog.filter(s => s.uploaded).map(s => ({ id: s.id, label: s.version ? `${s.name}, ${s.version}` : s.name })),
    ...docs.filter(d => d.uploaded).map(d => ({ id: d.id, label: `${d.name} (partitura de ${d.song})` })),
  ]

  const [step, setStep] = useState<Step>('checking')
  const [password, setPassword] = useState('')
  const [kind, setKind] = useState<Kind>('song')
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [version, setVersion] = useState('')
  const [target, setTarget] = useState(songNames[0] ?? '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [confirming, setConfirming] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    let active = true
    fetch('/api/entrar')
      .then(r => r.json())
      .then(({ ok }) => { if (active) setStep(ok ? 'form' : 'password') })
      .catch(() => { if (active) setStep('password') })
    return () => { active = false }
  }, [])

  // Evita cerrar la pestaña por accidente a mitad de una subida
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  const clearFile = () => {
    setFile(null)
    setName('')
    setVersion('')
    if (fileRef.current) fileRef.current.value = ''
  }

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label)
    setError('')
    setDone('')
    try {
      await work()
    } catch (err) {
      console.error(err)
      setError(err instanceof Notice ? err.message : 'Algo falló. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy('')
    }
  }

  const call = async (url: string, options: RequestInit) => {
    const response = await fetch(url, options)
    if (response.status === 401) {
      setStep('password')
      throw new Notice('Tu sesión terminó. Escribe la contraseña de nuevo.')
    }
    if (!response.ok) throw new Notice('No se pudo guardar el cambio. Inténtalo de nuevo.')
  }

  const enter = (e: React.FormEvent) => {
    e.preventDefault()
    run('Entrando…', async () => {
      const response = await fetch('/api/entrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (response.status === 429) throw new Notice('Demasiados intentos. Espera 15 minutos.')
      if (response.status === 401) throw new Notice('La contraseña no es correcta.')
      if (!response.ok) throw new Error(`Login: ${response.status}`)
      setPassword('')
      setStep('form')
    })
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return
    run('Preparando el archivo…', async () => {
      if (file.size > MAX_SIZE) throw new Notice('El archivo pesa más de 150 MB. Usa una versión más liviana.')
      const type = TYPES[extension(file.name)]
      if (!type || type.startsWith('audio/') !== (kind === 'song')) {
        throw new Notice(kind === 'song' ? 'Elige un audio MP3, M4A o WAV.' : 'Elige un PDF, JPG, PNG o WebP.')
      }
      // La sesión pudo vencer con el formulario abierto: se revisa antes de subir archivos pesados
      const session = await fetch('/api/entrar').then(r => r.json())
      if (!session.ok) {
        setStep('password')
        throw new Notice('Tu sesión terminó. Escribe la contraseña de nuevo.')
      }

      const asNotice = (err: Error) => { throw new Notice(err.message) }
      const title = name.trim()
      let item: Record<string, unknown>

      if (kind === 'song') {
        const { duration, peaks } = await readAudio(file).catch(asNotice)
        const url = await send(file, file.name, type, loaded => {
          setBusy(`Subiendo ${Math.floor((loaded / file.size) * 100)} %`)
        })
        item = { kind, name: title, version: version.trim(), url, duration, peaks }
      } else {
        const typed = new File([file], file.name, { type })
        const { pages, pageSize } = await readScore(typed).catch(asNotice)
        const isPdf = type === 'application/pdf'
        const total = pages.reduce((sum, page) => sum + page.size, isPdf ? file.size : 0)
        let sent = 0
        const sendPart = async (body: Blob, partName: string, partType: string) => {
          const url = await send(body, partName, partType, loaded => {
            setBusy(`Subiendo ${Math.min(100, Math.floor(((sent + loaded) / total) * 100))} %`)
          })
          sent += body.size
          return url
        }
        const pdf = isPdf ? await sendPart(file, file.name, type) : null
        const urls: string[] = []
        for (const [i, page] of pages.entries()) {
          urls.push(await sendPart(page, isPdf ? `pagina-${i + 1}.jpg` : file.name, isPdf ? 'image/jpeg' : type))
        }
        item = { kind, song: target, name: title, pdf, pages: urls, pageSize }
      }

      setBusy('Guardando…')
      await call('/api/canciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      })
      clearFile()
      setDone(`"${title}" ya está en la página.`)
      router.refresh()
    })
  }

  const remove = (id: string, label: string) => run('Borrando…', async () => {
    await call(`/api/canciones?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    setConfirming(null)
    setDone(`Se borró "${label}".`)
    router.refresh()
  })

  return (
    <dialog
      ref={dialogRef}
      className={css.dialog}
      aria-labelledby="subir-titulo"
      onCancel={e => { if (busy) e.preventDefault() }}
      onClose={onClose}
    >
      <div className={css.head}>
        <h2 id="subir-titulo">Agregar a la página</h2>
        <button type="button" className={css.icon} disabled={!!busy} aria-label="Cerrar"
          onClick={() => dialogRef.current?.close()}><X size={24} /></button>
      </div>

      {step === 'checking' && <p className={css.hint}>Revisando tu sesión…</p>}

      {step === 'password' && (
        <form onSubmit={enter} className={css.form}>
          <label>
            Contraseña
            <input type="password" autoComplete="current-password" autoFocus required value={password}
              onChange={e => setPassword(e.target.value)} />
          </label>
          <button type="submit" className={css.primary} disabled={!!busy || !password}>{busy || 'Entrar'}</button>
        </form>
      )}

      {step === 'form' && (
        <>
          <div className={css.kinds} role="group" aria-label="Qué quieres agregar">
            {([['song', 'Canción'], ['doc', 'Partitura']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={kind === value} disabled={!!busy}
                onClick={() => { setKind(value); clearFile(); setError(''); setDone('') }}>
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className={css.form}>
            <label>
              {kind === 'song' ? 'Audio' : 'Partitura o tablatura'}
              <input
                key={kind}
                ref={fileRef}
                type="file"
                required
                disabled={!!busy}
                accept={kind === 'song' ? '.mp3,.m4a,.wav' : '.pdf,.jpg,.jpeg,.png,.webp'}
                onChange={e => {
                  const picked = e.target.files?.[0] ?? null
                  setFile(picked)
                  setDone('')
                  setError('')
                  if (picked) setName(nameFromFile(picked))
                }}
              />
              <span className={css.hint}>
                {kind === 'song' ? 'MP3, M4A o WAV. Con MP3 o M4A carga más rápido.' : 'PDF o imagen.'}
              </span>
            </label>

            {kind === 'doc' && (
              <label>
                Canción
                <select value={target} disabled={!!busy} onChange={e => setTarget(e.target.value)}>
                  {songNames.map(n => <option key={n}>{n}</option>)}
                </select>
              </label>
            )}

            <label>
              {kind === 'song' ? 'Nombre de la canción' : 'Nombre de la partitura'}
              <input type="text" required maxLength={80} value={name} disabled={!!busy}
                placeholder={kind === 'song' ? 'Ej: Polideuco' : 'Ej: Batería'}
                onChange={e => setName(e.target.value)} />
            </label>

            {kind === 'song' && (
              <label>
                Versión (opcional)
                <input type="text" maxLength={80} value={version} disabled={!!busy} placeholder="Ej: Ensayo"
                  onChange={e => setVersion(e.target.value)} />
              </label>
            )}

            <button type="submit" className={css.primary} disabled={!!busy || !file || !name.trim()}>
              {busy || (kind === 'song' ? 'Subir canción' : 'Subir partitura')}
            </button>
          </form>
        </>
      )}

      <p className={css.status} role="status" data-error={!!error || undefined}>{error || done}</p>

      {step === 'form' && mine.length > 0 && (
        <section className={css.mine}>
          <h3>Lo que has subido</h3>
          <ul>
            {mine.map(({ id, label }) => (
              <li key={id}>
                <span>{label}</span>
                {confirming === id ? (
                  <span className={css.confirm}>
                    <button type="button" className={css.danger} disabled={!!busy} onClick={() => remove(id, label)}>
                      Borrar para siempre
                    </button>
                    <button type="button" disabled={!!busy} onClick={() => setConfirming(null)}>Cancelar</button>
                  </span>
                ) : (
                  <button type="button" disabled={!!busy} aria-label={`Borrar ${label}`}
                    onClick={() => setConfirming(id)}>Borrar</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </dialog>
  )
}
