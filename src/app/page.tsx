'use client'

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react'
import { Jost } from 'next/font/google'
import { Upload, Save, FolderOpen, X, Trash2, Smartphone, Maximize, Minimize, ChevronLeft, ChevronRight, Eye } from 'lucide-react'
import { STATIC_TRACKS } from '@/data/tracks'
import type { Track } from '@/types/track'
import type { Action, PlayerState } from '@/lib/control-types'
import {
  discard, forgetMissing, loadFirst, loadInOrder, readLoader, readLoaderServer, subscribeLoader,
} from '@/lib/track-loader'
import { BACKDROPS, FIRST_BACKDROP, pickBackdrop } from '@/lib/backdrops'
import { knobGain, trackGain } from '@/lib/levels'
import { RESTART_AFTER_S, neighbor } from '@/lib/navigate'
import Backdrop from '@/components/player/Backdrop'
import LoadingPanel from '@/components/player/LoadingPanel'
import NowBar from '@/components/player/NowBar'
import PairDialog from '@/components/player/PairDialog'
import TrackList from '@/components/player/TrackList'
import { useAudio } from '@/components/player/use-audio'
import { useControlHost } from '@/components/player/use-control-host'
import { useSlide } from '@/components/player/use-slide'
import { useShowMode } from '@/components/player/use-show-mode'
import css from '@/components/player/player.module.css'
import ConfirmDialog from '@/components/player/ConfirmDialog'
import UploadDialog from '@/components/player/UploadDialog'
import { UPLOADED_PREFIX, fetchUploaded, readSaved, saveList } from '@/components/player/uploaded-tracks'
import { measureLoudness } from '@/lib/loudness'
import { levelTrack, needsBoost, stepText } from '@/lib/leveler'
import { TARGET_LUFS } from '@/lib/levels'
import { upload } from '@vercel/blob/client'

const jost = Jost({ subsets: ['latin'], weight: ['400', '500', '600'] })

const NOTICE_MS = 5000

// El navegador no deja partir el sonido hasta que alguien haga clic en la página.
// Sin esto, el primer play desde el celular no sonaría.
const onFirstClick = (cb: () => void) => {
  const later = () => setTimeout(cb, 0)
  window.addEventListener('pointerup', later)
  window.addEventListener('keyup', later)
  return () => {
    window.removeEventListener('pointerup', later)
    window.removeEventListener('keyup', later)
  }
}
const readNeedsClick = () => navigator.userActivation ? !navigator.userActivation.hasBeenActive : false

// ── persistence ───────────────────────────────────────────────────────────────
const ORDER_KEY  = 'aa-order'
const HIDDEN_KEY = 'aa-hidden'
const SHOWS_KEY  = 'aa-shows'
const VOLUME_KEY = 'aa-volumen'
const LEVEL_KEY  = 'aa-igualar'
type ShowMap = Record<string, string[]>

function loadOrder(all: Track[]): Track[] {
  if (typeof window === 'undefined') return all
  try {
    const saved  = JSON.parse(localStorage.getItem(ORDER_KEY)  || '[]') as string[]
    const hidden = new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') as string[])
    if (!saved.length) return all.filter(t => !hidden.has(t.id))
    const map     = new Map(all.map(t => [t.id, t]))
    const ordered = saved.map(id => map.get(id)).filter(Boolean) as Track[]
    all.forEach(t => { if (!saved.includes(t.id)) ordered.push(t) })
    return ordered.filter(t => !hidden.has(t.id))
  } catch { return all }
}
function readHidden(): string[] { try { return JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') } catch { return [] } }
function saveOrder(t: Track[]) { localStorage.setItem(ORDER_KEY, JSON.stringify(t.map(x => x.id))) }
function loadNumber(key: string, fallback: number) {
  try { const v = Number(localStorage.getItem(key)); return localStorage.getItem(key) !== null && Number.isFinite(v) ? v : fallback } catch { return fallback }
}
function saveValue(key: string, value: string) { try { localStorage.setItem(key, value) } catch { /* sin almacenamiento */ } }
function loadShows(): ShowMap { try { return JSON.parse(localStorage.getItem(SHOWS_KEY) || '{}') } catch { return {} } }
function saveShows(s: ShowMap) { localStorage.setItem(SHOWS_KEY, JSON.stringify(s)) }

// ── page ──────────────────────────────────────────────────────────────────────
export default function Home() {
  const [allTracks, setAllTracks]   = useState<Track[]>(STATIC_TRACKS)
  const [tracks, setTracks]         = useState<Track[]>(STATIC_TRACKS)
  // La canción actual se guarda por su ID: así no cambia al reordenar la lista.
  const [pickedId, setPickedId]     = useState<string | null>(null)
  const [playing, setPlaying]       = useState(false)
  const [blocked, setBlocked]       = useState(false)
  const [entered, setEntered]       = useState(false)
  const [closed, setClosed]         = useState(false) // lista deslizada fuera de la pantalla
  const [notice, setNotice]         = useState<{ text: string } | null>(null)
  const [showPair, setShowPair]     = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [toDelete, setToDelete]     = useState<Track | null>(null)
  const [deleting, setDeleting]     = useState(false)
  const [hiddenCount, setHiddenCount] = useState(0)
  const [boost, setBoost]           = useState<{ id: string; text: string } | null>(null)
  const [showSave, setShowSave]     = useState(false)
  const [showLoad, setShowLoad]     = useState(false)
  const [showName, setShowName]     = useState('')
  const [shows, setShows]           = useState<ShowMap>({})
  const [mounted, setMounted]       = useState(false)
  // Se recuerdan al recargar: un accidente en vivo no debe volver el volumen al máximo.
  const [volume, setVolume]         = useState(100)
  const [leveling, setLeveling]     = useState(true)
  const [backdrop, setBackdrop]     = useState(FIRST_BACKDROP)
  const backdropMemory              = useRef({ bySong: new Map<string, string>(), used: [FIRST_BACKDROP] })

  const { items, sessionExpired } = useSyncExternalStore(subscribeLoader, readLoader, readLoaderServer)
  const neverClicked = useSyncExternalStore(onFirstClick, readNeedsClick, () => false)

  const track      = tracks.find(t => t.id === pickedId) ?? tracks[0] ?? null
  const currentId  = track?.id ?? null
  const firstHalf  = tracks.slice(0, Math.ceil(tracks.length / 2))
  const readyCount = tracks.filter(t => items[t.id]?.status === 'ready').length
  const allReady   = readyCount === tracks.length
  const modalOpen  = showPair || showUpload || showSave || showLoad || !!toDelete
  const needsClick = blocked || neverClicked

  // El reproductor se abre con la primera mitad lista y ya no se vuelve a cerrar.
  if (mounted && !entered && firstHalf.every(t => items[t.id]?.status === 'ready')) setEntered(true)

  const { show, idle, toggle: toggleShow } = useShowMode(modalOpen || !closed)
  const { page, panel, sliding, dragProps, onHandleClick } = useSlide(closed, setClosed)

  // "Solo animación" desliza la lista hacia afuera; al salir, la lista vuelve.
  const [wasShow, setWasShow] = useState(show)
  if (show !== wasShow) { setWasShow(show); setClosed(show) }

  // Siempre al día, también si llegan varias órdenes juntas desde el celular.
  const latest = useRef<{ tracks: Track[]; currentId: string | null; playing: boolean }>({ tracks, currentId, playing })
  useEffect(() => { latest.current = { tracks, currentId, playing } }, [tracks, currentId, playing])

  // ── datos ──
  useEffect(() => {
    // El set list sale de este equipo y no espera a la red.
    /* eslint-disable react-hooks/set-state-in-effect */
    const known = [...STATIC_TRACKS, ...readSaved()]
    setAllTracks(known)
    setTracks(loadOrder(known))
    setHiddenCount(readHidden().length)
    setShows(loadShows())
    setVolume(Math.min(100, Math.max(0, Math.round(loadNumber(VOLUME_KEY, 100)))))
    setLeveling(loadNumber(LEVEL_KEY, 1) !== 0)
    setMounted(true)
    /* eslint-enable react-hooks/set-state-in-effect */
    void forgetMissing('/backingtracks/', STATIC_TRACKS.map(t => t.url))

    // Pistas subidas: la lista del servidor manda. Sin internet, se usa la guardada.
    void fetchUploaded().then(uploaded => {
      if (!uploaded) return
      saveList(uploaded)
      void forgetMissing(UPLOADED_PREFIX, uploaded.map(t => t.url))
      const combined = [...STATIC_TRACKS, ...uploaded]
      setPickedId(latest.current.currentId)
      setAllTracks(combined)
      setTracks(loadOrder(combined))
    })
  }, [])

  // Primero la animación de rayos (pesa poco), después las pistas en el orden del set list
  // y al final los otros fondos. Los fondos nunca le quitan internet a una pista.
  useEffect(() => {
    if (!mounted) return
    const size = window.matchMedia('(max-width: 1023px)').matches ? 720 : 1080
    const [first, ...others] = BACKDROPS
    loadInOrder([
      { id: first.id, url: first.file(size), mime: 'video/mp4', optional: 'first' },
      ...tracks.map(t => ({ id: t.id, url: t.url, mime: t.mime ?? (t.format === 'wav' ? 'audio/wav' : 'audio/mpeg') })),
      ...others.map(b => ({ id: b.id, url: b.file(size), mime: 'video/mp4', optional: 'last' as const })),
    ])
  }, [mounted, tracks])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // ── reproducción: solo suenan pistas completas ──
  const lastBackdropSong = useRef<string | null>(null)
  const isReady = useCallback((id: string | null | undefined) => !!id && !!readLoader().items[id]?.src, [])
  // Cada canción que empieza a sonar trae su fondo, elegido al azar entre los que ya están.
  const changeBackdrop = useCallback((songId: string) => {
    const ready = BACKDROPS.map(b => b.id).filter(isReady)
    setBackdrop(shown => pickBackdrop(songId, ready, isReady(shown) ? shown : null, backdropMemory.current) ?? shown)
  }, [isReady])

  const setCurrent = useCallback((id: string | null, play: boolean) => {
    const before = latest.current
    if (id && play && (id !== before.currentId || !before.playing) && id !== lastBackdropSong.current) {
      lastBackdropSong.current = id
      changeBackdrop(id)
    }
    latest.current = { ...latest.current, currentId: id, playing: play }
    setPickedId(id)
    setPlaying(play)
  }, [changeBackdrop])

  const waitFor = useCallback((id: string) => {
    loadFirst(id)
    const name = latest.current.tracks.find(t => t.id === id)?.name
    setNotice({ text: `${name} todavía no está lista. Ahora es la primera en cargar.` })
  }, [])

  const play = useCallback((id: string) => {
    const now = latest.current
    if (!now.tracks.some(t => t.id === id)) return
    if (isReady(id)) { setBlocked(false); setCurrent(id, true); return }
    // Si algo está sonando, no se corta.
    if (!now.playing) setCurrent(id, false)
    waitFor(id)
  }, [isReady, setCurrent, waitFor])

  const pause = useCallback(() => setCurrent(latest.current.currentId, false), [setCurrent])

  const handlePlay = useCallback((id: string) => {
    if (id === latest.current.currentId && latest.current.playing) pause()
    else play(id)
  }, [play, pause])

  const handlePlayPause = useCallback(() => {
    if (latest.current.currentId) handlePlay(latest.current.currentId)
  }, [handlePlay])

  // Al terminar, queda elegida la siguiente, pero el play lo da el músico.
  const handleEnded = useCallback(() => {
    const { tracks: list, currentId: id } = latest.current
    const next = list[(list.findIndex(t => t.id === id) + 1) % list.length]
    setCurrent(next?.id ?? null, false)
    if (next && !isReady(next.id)) loadFirst(next.id)
  }, [isReady, setCurrent])

  const handleBlocked = useCallback(() => {
    setBlocked(true)
    pause()
    setNotice({ text: 'El navegador bloqueó el sonido. Haz un clic aquí y vuelve a dar play.' })
  }, [pause])

  const handleBroken = useCallback(() => {
    const { tracks: list, currentId: id } = latest.current
    if (!id) return
    pause()
    discard(id)
    setNotice({ text: `No se pudo abrir ${list.find(t => t.id === id)?.name}. Revisa su estado en la lista.` })
  }, [pause])

  const gain = knobGain(volume) * (leveling ? trackGain(track?.lufs) : 1)
  const { props: audioProps, time, duration, seek } = useAudio({
    id: currentId, src: currentId ? items[currentId]?.src : undefined, playing, gain,
    onEnded: handleEnded, onBlocked: handleBlocked, onBroken: handleBroken,
  })

  // Elegir otra canción: si algo está sonando, la nueva parte sola; si no, queda lista.
  const goTo = useCallback((id: string | null) => {
    if (!id) return
    if (latest.current.playing) { play(id); return }
    setCurrent(id, false)
    if (!isReady(id)) loadFirst(id)
  }, [play, setCurrent, isReady])

  const select = useCallback((id: string) => {
    if (!latest.current.tracks.some(t => t.id === id)) return
    setCurrent(id, false)
    if (!isReady(id)) loadFirst(id)
  }, [setCurrent, isReady])

  const ids = () => latest.current.tracks.map(t => t.id)
  const handleNext = useCallback(() => goTo(neighbor(ids(), latest.current.currentId, 1)), [goTo])
  const handlePrev = useCallback(() => {
    if (time > RESTART_AFTER_S) seek(0)
    else goTo(neighbor(ids(), latest.current.currentId, -1))
  }, [time, seek, goTo])

  const changeVolume = useCallback((value: number) => {
    const clean = Math.round(Math.min(100, Math.max(0, value)))
    setVolume(clean)
    saveValue(VOLUME_KEY, String(clean))
  }, [])
  const toggleLeveling = useCallback(() => {
    setLeveling(on => { saveValue(LEVEL_KEY, on ? '0' : '1'); return !on })
  }, [])

  // Si un fondo no se puede abrir, se bajará de nuevo; mientras, sigue el que había.
  const handleBackdropBroken = useCallback((src: string) => {
    const id = BACKDROPS.find(b => readLoader().items[b.id]?.src === src)?.id
    if (id) discard(id)
  }, [])

  // ── set list ──
  const changeTracks = useCallback((next: Track[]) => {
    const id = latest.current.currentId
    const keep = next.some(t => t.id === id) ? id : next[0]?.id ?? null
    latest.current = { ...latest.current, tracks: next }
    setTracks(next); saveOrder(next)
    // Si la canción que sonaba ya no está en la lista, se detiene.
    setCurrent(keep, keep === id && latest.current.playing)
  }, [setCurrent])

  const handleReorder = useCallback((ids: string[]) => {
    const list = latest.current.tracks
    const place = (t: Track) => { const i = ids.indexOf(t.id); return i < 0 ? ids.length : i }
    changeTracks([...list].sort((a, b) => place(a) - place(b)))
  }, [changeTracks])

  // Quitar pide confirmación. Una pista subida se borra del almacenamiento y libera espacio;
  // las 9 originales son parte del sitio: solo se ocultan y se pueden volver a mostrar.
  const handleDelete = useCallback((id: string) => {
    setToDelete(latest.current.tracks.find(t => t.id === id) ?? null)
  }, [])

  const confirmDelete = useCallback(async () => {
    const target = toDelete
    if (!target) return
    if (target.source === 'uploaded' && target.storage_path) {
      setDeleting(true)
      const ok = await fetch(`/api/pistas?id=${encodeURIComponent(target.storage_path)}`, { method: 'DELETE' })
        .then(r => r.ok || r.status === 404, () => false)
      setDeleting(false)
      if (!ok) {
        setToDelete(null)
        setNotice({ text: `No se pudo borrar ${target.name}. Revisa internet e inténtalo de nuevo.` })
        return
      }
      setAllTracks(prev => {
        const next = prev.filter(t => t.id !== target.id)
        saveList(next)
        void forgetMissing(UPLOADED_PREFIX, next.filter(t => t.source === 'uploaded').map(t => t.url))
        return next
      })
    } else {
      const hidden = [...new Set([...readHidden(), target.id])]
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden))
      setHiddenCount(hidden.length)
    }
    changeTracks(latest.current.tracks.filter(t => t.id !== target.id))
    setToDelete(null)
  }, [toDelete, changeTracks])

  const restoreHidden = useCallback(() => {
    localStorage.removeItem(HIDDEN_KEY)
    setHiddenCount(0)
    const shown = new Set(latest.current.tracks.map(t => t.id))
    changeTracks([...latest.current.tracks, ...allTracks.filter(t => !shown.has(t.id))])
  }, [allTracks, changeTracks])

  const handleTrackAdded = useCallback((added: Track) => {
    setAllTracks(prev => { const next = [...prev, added]; saveList(next); return next })
    changeTracks([...latest.current.tracks, added])
  }, [changeTracks])

  // "Igualar volumen": crea una copia nivelada de una pista subida que suena más baja,
  // la sube y reemplaza a la anterior. Si esa pista está sonando, no se corta: la versión
  // nueva se carga cuando se pause.
  const refreshLater = useRef(new Set<string>())
  useEffect(() => {
    if (playing) return
    for (const id of refreshLater.current) discard(id)
    refreshLater.current.clear()
  }, [playing])

  const boostTrack = useCallback(async (id: string) => {
    const target = latest.current.tracks.find(t => t.id === id)
    const src = readLoader().items[id]?.src
    if (!target?.storage_path || typeof target.lufs !== 'number' || !src || boost) return
    // La librería puede avisar un último avance después de terminar: ese aviso se ignora.
    let active = true
    let uploading = false
    const show = (text: string) => { if (active) setBoost({ id, text }) }
    try {
      show(stepText('decode'))
      const leveled = await levelTrack(await fetch(src).then(r => r.blob()), target.lufs, (step, progress) => show(stepText(step, progress)))
      show('Subiendo 0 %')
      uploading = true
      const safe = target.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').slice(0, 50)
      const blob = await upload(`pistas/archivos/${safe}-nivelada.mp3`, leveled.file, {
        access: 'private',
        handleUploadUrl: '/api/pistas/subir',
        contentType: 'audio/mpeg',
        multipart: leveled.file.size > 20 * 1024 * 1024,
        onUploadProgress: ({ percentage }) => { if (uploading) show(`Subiendo ${Math.min(99, Math.round(percentage))} %`) },
      })
      uploading = false
      show('Guardando')
      const res = await fetch('/api/pistas', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: target.storage_path, replaceUrl: blob.url, format: 'mp3', lufs: leveled.lufs }),
      })
      if (!res.ok) throw new Error('save')
      const update = (t: Track) => (t.id === id ? { ...t, lufs: leveled.lufs, format: 'mp3', mime: 'audio/mpeg' } : t)
      setTracks(prev => prev.map(update))
      setAllTracks(prev => { const next = prev.map(update); saveList(next); return next })
      if (latest.current.currentId === id && latest.current.playing) refreshLater.current.add(id)
      else discard(id)
      setNotice({
        text: leveled.capped
          ? `${target.name} se subió ${leveled.gainDb.toLocaleString('es-CL')} dB, lo máximo sin aplastar los golpes.`
          : `${target.name} se subió ${leveled.gainDb.toLocaleString('es-CL')} dB y ahora está pareja con las demás.`,
      })
    } catch {
      setNotice({ text: `No se pudo igualar ${target.name}. Revisa internet e inténtalo de nuevo.` })
    } finally {
      active = false
      setBoost(null)
    }
  }, [boost])

  // Una pista sin medición de volumen se mide sola, de a una y solo con la música en pausa.
  const measured = useRef(new Set<string>())
  const [measureTurn, setMeasureTurn] = useState(0)
  useEffect(() => {
    if (playing || !mounted) return
    const target = tracks.find(t => t.lufs === undefined && items[t.id]?.src && !measured.current.has(t.id))
    if (!target) return
    measured.current.add(target.id)
    let alive = true
    void fetch(items[target.id]!.src!).then(r => r.blob()).then(measureLoudness).then(({ lufs }) => {
      if (lufs === null || !alive) return
      const withLufs = (t: Track) => (t.id === target.id ? { ...t, lufs } : t)
      setTracks(prev => prev.map(withLufs))
      setAllTracks(prev => { const next = prev.map(withLufs); saveList(next); return next })
      if (target.source === 'uploaded' && target.storage_path) {
        void fetch('/api/pistas', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: target.storage_path, lufs }),
        }).catch(() => {})
      }
    }).catch(() => {}).finally(() => setMeasureTurn(n => n + 1))
    return () => { alive = false }
  }, [tracks, items, playing, mounted, measureTurn])

  const saveShow = () => {
    if (!showName.trim()) return
    const u = { ...shows, [showName.trim()]: tracks.map(t => t.id) }
    setShows(u); saveShows(u); setShowSave(false); setShowName('')
  }
  const loadShow = (name: string) => {
    const map = new Map(allTracks.map(t => [t.id, t]))
    changeTracks(shows[name].map(id => map.get(id)).filter(Boolean) as Track[])
    setShowLoad(false)
  }
  const delShow = (name: string) => { const u = { ...shows }; delete u[name]; setShows(u); saveShows(u) }

  // ── control desde el celular ──
  const getState = useCallback((): PlayerState => ({
    tracks: tracks.map(({ id, name, artist }) => ({ id, name, artist })),
    items: Object.fromEntries(tracks.flatMap(t => {
      const item = items[t.id]
      return item ? [[t.id, { ...item, src: undefined }]] : []
    })),
    currentId, playing, time, duration, needsClick, volume,
  }), [tracks, items, currentId, playing, time, duration, needsClick, volume])

  const handleAction = useCallback((action: Action) => {
    if (action.type === 'play') play(action.id)
    else if (action.type === 'pause') pause()
    else if (action.type === 'restart') seek(0)
    else if (action.type === 'seek' && Number.isFinite(action.time)) seek(action.time)
    else if (action.type === 'select' && typeof action.id === 'string') select(action.id)
    else if (action.type === 'order' && Array.isArray(action.ids)) handleReorder(action.ids)
    else if (action.type === 'volume' && Number.isFinite(action.value)) changeVolume(action.value)
  }, [play, pause, seek, select, handleReorder, changeVolume])

  const control = useControlHost(getState, handleAction)
  const phoneOn = control.status === 'direct' || control.status === 'internet'

  const { touch } = control
  const statuses = tracks.map(t => items[t.id]?.status).join()
  useEffect(() => { touch() }, [touch, tracks, currentId, playing, duration, needsClick, volume, statuses])

  // ── teclado: espacio para play o pausa, F para solo animación, L para la lista ──
  useEffect(() => {
    if (!entered || modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      // Después de mover el volumen, la barra espaciadora sigue sirviendo para play o pausa.
      if (target.closest('input:not([type=range]), [aria-roledescription]')) return
      if (e.key === ' ' && !target.closest('button, a')) handlePlayPause()
      else if (e.key === 'f' || e.key === 'F') toggleShow()
      else if (e.key === 'l' || e.key === 'L') setClosed(c => !c)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [entered, modalOpen, handlePlayPause, toggleShow])

  return (
    <div className={jost.className}>
      <main
        ref={page}
        className={css.page}
        data-view={!entered ? 'loading' : show ? 'show' : 'player'}
        data-closed={closed || undefined}
        data-sliding={sliding || undefined}
        data-idle={idle || undefined}
        // Con el mouse los botones no toman el foco, así la barra espaciadora siempre reproduce o pausa.
        onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}
      >
        {/* La animación va siempre al fondo, detrás de todo. */}
        <div className={css.stage} onDoubleClick={entered ? toggleShow : undefined}>
          <Backdrop className={css.video} src={items[backdrop]?.src ?? items[FIRST_BACKDROP]?.src ?? null} onBroken={handleBackdropBroken} />
        </div>

        {!entered && (
          <LoadingPanel
            tracks={firstHalf} items={items}
            sessionExpired={sessionExpired} onEnter={() => setEntered(true)}
          />
        )}

        <button
          type="button" className={css.handle} onClick={onHandleClick} {...dragProps}
          aria-expanded={!closed} aria-controls="set-list"
          aria-label={closed ? 'Mostrar la lista' : 'Esconder la lista'}
          title={closed ? 'Mostrar la lista (tecla L)' : 'Esconder la lista (tecla L)'}
        >
          {closed ? <ChevronLeft size={30} /> : <ChevronRight size={30} />}
        </button>

        <div id="set-list" ref={panel} className={css.panel} inert={closed && !sliding}>
          <header className={css.listHead} {...dragProps}>
            <h1>Set list</h1>
            <p className={css.summary} data-ready={allReady || undefined} role="status">
              {sessionExpired && !allReady
                ? <>Tu sesión venció. <a href="/entrar">Entra de nuevo</a> para cargar las que faltan.</>
                : allReady ? 'Todas listas. No cierres esta página.'
                : `${readyCount} de ${tracks.length} listas. Deja esta página abierta.`}
            </p>
            <div className={css.listTools}>
              <button type="button" onClick={() => setShowPair(true)} data-on={phoneOn || undefined} title={phoneOn ? 'Celular conectado' : 'Controlar con el celular'}>
                <Smartphone size={20} /> Celular
              </button>
              <button type="button" onClick={toggleShow} title="Tecla F">
                {show ? <Minimize size={20} /> : <Maximize size={20} />}
                {show ? 'Salir' : 'Solo animación'}
              </button>
              {Object.keys(shows).length > 0 && (
                <button type="button" onClick={() => setShowLoad(true)}><FolderOpen size={20} /> Shows</button>
              )}
              <button type="button" onClick={() => setShowSave(true)} title="Guardar este orden como show"><Save size={20} /> Guardar</button>
              <button type="button" onClick={() => setShowUpload(true)}><Upload size={20} /> Subir</button>
              {hiddenCount > 0 && (
                <button type="button" onClick={restoreHidden} title="Vuelve a mostrar las pistas originales que quitaste">
                  <Eye size={20} /> {hiddenCount === 1 ? 'Mostrar 1 quitada' : `Mostrar ${hiddenCount} quitadas`}
                </button>
              )}
            </div>
          </header>
          <div className={css.listScroll}>
            {mounted && (
              <TrackList
                tracks={tracks} currentId={currentId} isPlaying={playing} items={items}
                onPlay={handlePlay} onReorder={handleReorder} onDelete={handleDelete}
              />
            )}
          </div>
          {track?.source === 'uploaded' && needsBoost(track.lufs) && (
            <div className={css.quiet}>
              <p>
                {boost?.id === track.id ? boost.text
                  : `Suena ${(TARGET_LUFS - track.lufs!).toLocaleString('es-CL', { maximumFractionDigits: 1 })} dB más baja que el resto.`}
              </p>
              {boost?.id !== track.id && (
                <button type="button" onClick={() => void boostTrack(track.id)} disabled={!!boost || !items[track.id]?.src}>
                  Igualar volumen
                </button>
              )}
            </div>
          )}
          <NowBar
            track={track} state={track ? items[track.id] : undefined}
            isPlaying={playing} time={time} duration={duration} volume={volume}
            onPlayPause={handlePlayPause} onPrev={handlePrev} onNext={handleNext} onSeek={seek} onVolume={changeVolume}
          />
          <label className={css.leveling} title="Baja las pistas más fuertes al nivel de las demás">
            <input type="checkbox" checked={leveling} onChange={toggleLeveling} />
            Igualar volumen entre pistas
          </label>
        </div>

        <audio {...audioProps} />

        {entered && (notice
          ? <p className={css.notice} role="status">{notice.text}</p>
          : phoneOn && needsClick && <p className={css.notice} role="status">Haz un clic aquí para que el celular pueda activar el sonido.</p>
        )}

        {showUpload && <UploadDialog onAdded={handleTrackAdded} onClose={() => setShowUpload(false)} />}

        {toDelete && (
          <ConfirmDialog
            title={toDelete.source === 'uploaded' ? '¿Borrar esta pista?' : '¿Quitar esta pista del set list?'}
            confirm={toDelete.source === 'uploaded' ? 'Borrar para siempre' : 'Quitar'}
            danger={toDelete.source === 'uploaded'}
            busy={deleting}
            onConfirm={confirmDelete}
            onClose={() => { if (!deleting) setToDelete(null) }}
          >
            {toDelete.source === 'uploaded' ? (
              <p><strong>{toDelete.name}</strong> se borrará del almacenamiento y se liberará su espacio. No se puede deshacer: para tenerla de nuevo habrá que volver a subirla.</p>
            ) : (
              <p><strong>{toDelete.name}</strong> es una de las pistas originales del sitio: no se borra, solo se oculta en este equipo. Puedes volver a mostrarla con &quot;Mostrar quitadas&quot;.</p>
            )}
          </ConfirmDialog>
        )}

        {showPair && (
          <PairDialog
            status={control.status} createCode={control.createCode}
            onDisconnect={control.disconnect} onClose={() => setShowPair(false)}
          />
        )}
      </main>


      {/* ── SAVE SHOW ── */}
      {showSave && (
        <div style={overlay} onClick={() => setShowSave(false)}>
          <div style={modal} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontSize: 24, fontWeight: 500, color: '#eceae6', marginBottom: 4 }}>Guardar Set List</h3>
            <p style={{ fontSize: 17, color: '#a9b4c4', marginBottom: 16 }}>Guarda el orden actual como un show</p>
            <input
              autoFocus type="text" placeholder="Ej: Show Santiago, Ensayo Viernes…"
              value={showName} onChange={e => setShowName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveShow()}
              style={inputStyle}
            />
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => setShowSave(false)} style={{ ...btnGhost, flex: 1, justifyContent: 'center', padding: '10px' }}>Cancelar</button>
              <button onClick={saveShow} disabled={!showName.trim()} style={{ ...btnSilver, flex: 1, justifyContent: 'center', padding: '10px', opacity: showName.trim() ? 1 : 0.4 }}>Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* ── LOAD SHOW ── */}
      {showLoad && (
        <div style={overlay} onClick={() => setShowLoad(false)}>
          <div style={{ ...modal, padding: 0, overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,.05)' }}>
              <h3 style={{ fontSize: 24, fontWeight: 500, color: '#eceae6' }}>Mis Shows</h3>
              <button onClick={() => setShowLoad(false)} style={{ color: '#a9b4c4', padding: 12, background: 'none', border: 'none', cursor: 'pointer' }} aria-label="Cerrar"><X size={22} /></button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
              {Object.keys(shows).map(name => (
                <div key={name} onClick={() => loadShow(name)}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', borderRadius: 12,
                    background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)', cursor: 'pointer' }}
                  className="show-item">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 19, fontWeight: 500, color: '#eceae6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</p>
                    <p style={{ fontSize: 16, color: '#a9b4c4', marginTop: 2 }}>{shows[name].length} pistas</p>
                  </div>
                  <button onClick={e => { e.stopPropagation(); delShow(name) }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#8290a5', padding: 14, borderRadius: 8 }}
                    className="del-btn">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
            <div style={{ padding: '0 16px 16px' }}>
              <button onClick={() => setShowLoad(false)} style={{ ...btnGhost, width: '100%', justifyContent: 'center', padding: '10px' }}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .show-item:hover { background: rgba(255,255,255,.06) !important; }
        .del-btn:hover   { color: #f87171 !important; background: rgba(248,113,113,0.1) !important; }
      `}</style>
    </div>
  )
}

// ── style tokens ──────────────────────────────────────────────────────────────
const btnGhost: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6,
  padding: '6px 12px', minHeight: 48, borderRadius: 8, cursor: 'pointer',
  background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)',
  color: '#c3ccd9', fontSize: 17,
}
const btnSilver: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6,
  padding: '6px 14px', minHeight: 48, borderRadius: 8, cursor: 'pointer',
  background: '#eceae6', border: 'none',
  color: '#000', fontSize: 17, fontWeight: 600,
}
const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 100,
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
  background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)',
}
const modal: React.CSSProperties = {
  width: '100%', maxWidth: 400, borderRadius: 20, padding: 24,
  background: '#121a26', border: '1px solid rgba(192,192,192,0.1)',
  position: 'relative',
}
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '12px 16px', borderRadius: 12, marginBottom: 16,
  background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)',
  color: '#e0e0e0', fontSize: 18, outline: 'none', boxSizing: 'border-box',
}
