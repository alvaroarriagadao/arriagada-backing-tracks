'use client'

import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react'
import { Jost } from 'next/font/google'
import { Upload, Save, FolderOpen, X, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { STATIC_TRACKS } from '@/data/tracks'
import type { Track } from '@/types/track'
import {
  discard, forgetMissing, loadFirst, loadInOrder, readLoader, readLoaderServer, subscribeLoader,
} from '@/lib/track-loader'
import LogoLoop from '@/components/canciones/LogoLoop'
import AudioPlayer from '@/components/player/AudioPlayer'
import LoadingPanel from '@/components/player/LoadingPanel'
import TrackList from '@/components/player/TrackList'
import { useShowMode } from '@/components/player/use-show-mode'
import css from '@/components/player/player.module.css'
import UploadModal from '@/components/UploadModal'

const jost = Jost({ subsets: ['latin'], weight: ['400', '500', '600'] })

const VIDEO_ID = 'animacion'
const NOTICE_MS = 5000

// ── persistence ───────────────────────────────────────────────────────────────
const ORDER_KEY  = 'aa-order'
const HIDDEN_KEY = 'aa-hidden'
const SHOWS_KEY  = 'aa-shows'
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
function saveOrder(t: Track[]) { localStorage.setItem(ORDER_KEY, JSON.stringify(t.map(x => x.id))) }
function loadShows(): ShowMap { try { return JSON.parse(localStorage.getItem(SHOWS_KEY) || '{}') } catch { return {} } }
function saveShows(s: ShowMap) { localStorage.setItem(SHOWS_KEY, JSON.stringify(s)) }

// ── page ──────────────────────────────────────────────────────────────────────
export default function Home() {
  const [allTracks, setAllTracks]   = useState<Track[]>(STATIC_TRACKS)
  const [tracks, setTracks]         = useState<Track[]>(STATIC_TRACKS)
  const [index, setIndex]           = useState(0)
  const [playing, setPlaying]       = useState(false)
  const [entered, setEntered]       = useState(false)
  const [listOpen, setListOpen]     = useState(false)
  const [notice, setNotice]         = useState<{ text: string } | null>(null)
  const [showUpload, setShowUpload] = useState(false)
  const [showSave, setShowSave]     = useState(false)
  const [showLoad, setShowLoad]     = useState(false)
  const [showName, setShowName]     = useState('')
  const [shows, setShows]           = useState<ShowMap>({})
  const [mounted, setMounted]       = useState(false)

  const { items, sessionExpired } = useSyncExternalStore(subscribeLoader, readLoader, readLoaderServer)
  const isReady = useCallback((track: Track | undefined) => !!track && !!readLoader().items[track.id]?.src, [])

  const track      = tracks[index] ?? null
  const firstHalf  = tracks.slice(0, Math.ceil(tracks.length / 2))
  const readyCount = tracks.filter(t => items[t.id]?.status === 'ready').length
  const allReady   = readyCount === tracks.length
  const modalOpen  = showUpload || showSave || showLoad

  // El reproductor se abre con la primera mitad lista y ya no se vuelve a cerrar.
  if (mounted && !entered && firstHalf.every(t => items[t.id]?.status === 'ready')) setEntered(true)

  const { show, hidden, toggle: toggleShow } = useShowMode(!playing || listOpen || modalOpen || !!notice)

  // ── datos ──
  const latest = useRef({ tracks, index })
  useEffect(() => { latest.current = { tracks, index } }, [tracks, index])

  useEffect(() => {
    // El set list sale de este equipo y no espera a la red.
    /* eslint-disable react-hooks/set-state-in-effect */
    setTracks(loadOrder(STATIC_TRACKS))
    setShows(loadShows())
    setMounted(true)
    /* eslint-enable react-hooks/set-state-in-effect */
    void forgetMissing('/backingtracks/', STATIC_TRACKS.map(t => t.url))

    supabase.from('tracks').select('*').order('position').then(({ data }) => {
      if (!data?.length) return
      const db: Track[] = data.map(r => ({
        id: `db_${r.id}`, name: r.name, artist: '',
        url: r.file_url, format: r.format as 'mp3' | 'wav',
        source: 'uploaded' as const, storage_path: r.file_path,
      }))
      const combined = [...STATIC_TRACKS, ...db]
      const next = loadOrder(combined)
      const id = latest.current.tracks[latest.current.index]?.id
      setAllTracks(combined)
      setTracks(next)
      setIndex(Math.max(0, next.findIndex(t => t.id === id)))
    })
  }, [])

  // Primero la animación (pesa poco) y después las pistas en el orden del set list.
  useEffect(() => {
    if (!mounted) return
    const size = window.matchMedia('(max-width: 1023px)').matches ? 720 : 1080
    loadInOrder([
      { id: VIDEO_ID, url: `/songs/video/rayos-${size}.mp4`, mime: 'video/mp4' },
      ...tracks.map(t => ({ id: t.id, url: t.url, mime: t.format === 'wav' ? 'audio/wav' : 'audio/mpeg' })),
    ])
  }, [mounted, tracks])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // ── reproducción: solo suenan pistas completas ──
  const waitFor = useCallback((t: Track) => {
    loadFirst(t.id)
    setNotice({ text: `${t.name} todavía no está lista. Ahora es la primera en cargar.` })
  }, [])

  const select = useCallback((i: number) => {
    const t = tracks[i]
    if (!t) return
    if (isReady(t)) { setIndex(i); setPlaying(true); return }
    // Si algo está sonando, no se corta.
    if (!playing) setIndex(i)
    waitFor(t)
  }, [tracks, playing, isReady, waitFor])

  const handlePlay = useCallback((i: number) => {
    if (i === index && isReady(tracks[i])) setPlaying(p => !p)
    else select(i)
  }, [index, tracks, isReady, select])

  const handlePlayPause = useCallback(() => handlePlay(index), [handlePlay, index])
  const handleNext = useCallback(() => select((index + 1) % tracks.length), [select, index, tracks.length])
  const handlePrev = useCallback(() => select((index - 1 + tracks.length) % tracks.length), [select, index, tracks.length])

  const handleEnded = useCallback((shuffle: boolean) => {
    const others = tracks.map((_, i) => i).filter(i => i !== index && isReady(tracks[i]))
    const next = shuffle && others.length
      ? others[Math.floor(Math.random() * others.length)]
      : (index + 1) % tracks.length
    if (next === index) { setPlaying(false); return }
    setIndex(next)
    if (!isReady(tracks[next])) {
      // No parte sola cuando termine de cargar: en vivo, el play lo da el músico.
      setPlaying(false)
      waitFor(tracks[next])
    }
  }, [tracks, index, isReady, waitFor])

  const handleBlocked = useCallback(() => setPlaying(false), [])
  const handleBroken = useCallback(() => {
    if (!track) return
    setPlaying(false)
    discard(track.id)
    setNotice({ text: `No se pudo abrir ${track.name}. Revisa su estado en la lista.` })
  }, [track])

  // ── set list ──
  const handleReorder = useCallback((reordered: Track[]) => {
    const id = tracks[index]?.id
    setTracks(reordered); saveOrder(reordered)
    if (id) { const ni = reordered.findIndex(t => t.id === id); if (ni !== -1) setIndex(ni) }
  }, [tracks, index])

  const handleDelete = useCallback(async (target: Track) => {
    if (target.source === 'uploaded' && target.storage_path) {
      await supabase.storage.from('backing-tracks').remove([target.storage_path])
      await supabase.from('tracks').delete().eq('id', target.id.replace('db_', ''))
    }
    const hiddenIds = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') as string[]
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hiddenIds, target.id]))
    const next = tracks.filter(t => t.id !== target.id)
    const ri   = tracks.findIndex(t => t.id === target.id)
    const ni   = ri <= index && index > 0 ? index - 1 : index
    setTracks(next); saveOrder(next); setIndex(ni)
    if (!isReady(next[ni])) setPlaying(false)
  }, [tracks, index, isReady])

  const handleTracksAdded = useCallback((added: Track[]) => {
    setAllTracks(prev => [...prev, ...added])
    setTracks(prev => { const n = [...prev, ...added]; saveOrder(n); return n })
    setShowUpload(false)
  }, [])

  const saveShow = () => {
    if (!showName.trim()) return
    const u = { ...shows, [showName.trim()]: tracks.map(t => t.id) }
    setShows(u); saveShows(u); setShowSave(false); setShowName('')
  }
  const loadShow = (name: string) => {
    const ids = shows[name]; const map = new Map(allTracks.map(t => [t.id, t]))
    const ord = ids.map(id => map.get(id)).filter(Boolean) as Track[]
    setTracks(ord); saveOrder(ord)
    const ni = Math.max(0, ord.findIndex(t => t.id === tracks[index]?.id))
    setIndex(ni); setShowLoad(false)
    if (!isReady(ord[ni])) setPlaying(false)
  }
  const delShow = (name: string) => { const u = { ...shows }; delete u[name]; setShows(u); saveShows(u) }

  const handleToggleShow = useCallback(() => { setListOpen(false); toggleShow() }, [toggleShow])
  const handleToggleList = useCallback(() => setListOpen(open => !open), [])

  return (
    <div className={jost.className}>
      <main
        className={css.page}
        data-view={!entered ? 'loading' : show ? 'show' : 'player'}
        data-list={listOpen || undefined}
        data-hidden={hidden || undefined}
        // Con el mouse los botones no toman el foco, así la barra espaciadora siempre reproduce o pausa.
        onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}
      >
        {/* La misma animación sirve para la carga, el reproductor y la pantalla completa. */}
        <div className={css.stage} onDoubleClick={entered ? handleToggleShow : undefined}>
          <LogoLoop className={css.video} src={items[VIDEO_ID]?.src ?? null} />
        </div>

        {!entered && (
          <LoadingPanel
            tracks={firstHalf} totalTracks={tracks.length} items={items}
            sessionExpired={sessionExpired} onEnter={() => setEntered(true)}
          />
        )}

        <section className={css.list} aria-label="Set list">
          <header className={css.listHead}>
            <div>
              <h1>Set list</h1>
              <p className={css.summary} data-ready={allReady || undefined} role="status">
                {sessionExpired && !allReady
                  ? <>Tu sesión venció. <a href="/entrar">Entra de nuevo</a> para cargar las que faltan.</>
                  : allReady ? 'Todas listas. Puedes tocar sin internet si no cierras esta página.'
                  : `${readyCount} de ${tracks.length} listas. Deja esta página abierta.`}
              </p>
            </div>
            <div className={css.listTools}>
              {Object.keys(shows).length > 0 && (
                <button type="button" onClick={() => setShowLoad(true)}><FolderOpen size={20} /> Shows</button>
              )}
              <button type="button" onClick={() => setShowSave(true)}><Save size={20} /> Guardar show</button>
              <button type="button" onClick={() => setShowUpload(true)}><Upload size={20} /> Subir</button>
            </div>
          </header>
          <div className={css.listScroll}>
            {mounted && (
              <TrackList
                tracks={tracks} currentIndex={index} isPlaying={playing} items={items}
                onPlay={handlePlay} onReorder={handleReorder} onDelete={handleDelete}
              />
            )}
          </div>
        </section>

        <AudioPlayer
          track={track}
          state={track ? items[track.id] : undefined}
          isPlaying={playing}
          show={show}
          listOpen={listOpen}
          hotkeys={entered && !modalOpen}
          onPlayPause={handlePlayPause}
          onNext={handleNext}
          onPrev={handlePrev}
          onEnded={handleEnded}
          onBlocked={handleBlocked}
          onBroken={handleBroken}
          onToggleShow={handleToggleShow}
          onToggleList={handleToggleList}
        />

        {notice && entered && <p className={css.notice} role="status">{notice.text}</p>}
      </main>

      {/* ── UPLOAD ── */}
      {showUpload && <UploadModal onClose={() => setShowUpload(false)} onTracksAdded={handleTracksAdded} />}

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
