'use client'

import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { Upload, ListMusic, Save, FolderOpen, X, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { STATIC_TRACKS } from '@/data/tracks'
import type { Track } from '@/types/track'
import AudioPlayer from '@/components/AudioPlayer'
import TrackList from '@/components/TrackList'
import NowPlaying from '@/components/NowPlaying'
import UploadModal from '@/components/UploadModal'
import LoginScreen from '@/components/LoginScreen'
import { getSession } from '@/lib/auth'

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
  const [authed, setAuthed]         = useState(false)
  const [allTracks, setAllTracks]   = useState<Track[]>(STATIC_TRACKS)
  const [tracks, setTracks]         = useState<Track[]>(STATIC_TRACKS)
  const [index, setIndex]           = useState(0)
  const [playing, setPlaying]       = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [showSave, setShowSave]     = useState(false)
  const [showLoad, setShowLoad]     = useState(false)
  const [showName, setShowName]     = useState('')
  const [shows, setShows]           = useState<ShowMap>({})
  const [mounted, setMounted]       = useState(false)

  // Check session on mount
  useEffect(() => { setAuthed(getSession()) }, [])

  useEffect(() => {
    if (!authed) return
    let combined = [...STATIC_TRACKS]
    supabase.from('tracks').select('*').order('position').then(({ data }) => {
      if (data?.length) {
        const db: Track[] = data.map(r => ({
          id: `db_${r.id}`, name: r.name, artist: '',
          url: r.file_url, format: r.format as 'mp3' | 'wav',
          source: 'uploaded' as const, storage_path: r.file_path,
        }))
        combined = [...combined, ...db]
        setAllTracks(combined)
      }
      setTracks(loadOrder(combined))
      setShows(loadShows())
      setMounted(true)
    })
  }, [authed])

  const handlePlay    = useCallback((i: number) => { if (i === index) setPlaying(p => !p); else { setIndex(i); setPlaying(true) } }, [index])
  const handleNext    = useCallback(() => { setIndex(i => (i + 1) % tracks.length); setPlaying(true) }, [tracks.length])
  const handlePrev    = useCallback(() => { setIndex(i => (i - 1 + tracks.length) % tracks.length); setPlaying(true) }, [tracks.length])
  const handleEnded   = useCallback(() => { setIndex(i => (i + 1) % tracks.length); setPlaying(true) }, [tracks.length])

  const handleReorder = useCallback((reordered: Track[]) => {
    const id = tracks[index]?.id
    setTracks(reordered); saveOrder(reordered)
    if (id) { const ni = reordered.findIndex(t => t.id === id); if (ni !== -1) setIndex(ni) }
  }, [tracks, index])

  const handleDelete = useCallback(async (track: Track) => {
    if (track.source === 'uploaded' && track.storage_path) {
      await supabase.storage.from('backing-tracks').remove([track.storage_path])
      await supabase.from('tracks').delete().eq('id', track.id.replace('db_', ''))
    }
    const hidden = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') as string[]
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden, track.id]))
    const next = tracks.filter(t => t.id !== track.id)
    const ri   = tracks.findIndex(t => t.id === track.id)
    setTracks(next); saveOrder(next)
    if (ri <= index && index > 0) setIndex(i => i - 1)
    if (!next.length) setPlaying(false)
  }, [tracks, index])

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
    const ni = ord.findIndex(t => t.id === tracks[index]?.id)
    setIndex(ni !== -1 ? ni : 0); setShowLoad(false)
  }
  const delShow = (name: string) => { const u = { ...shows }; delete u[name]; setShows(u); saveShows(u) }

  return (
    <>
      {/* ── LOGIN — shown until authenticated ── */}
      {!authed && <LoginScreen onAuth={() => setAuthed(true)} />}

      {/*
        ════════════════════════════════════════════════════════
        ROOT LAYOUT: flex row, full viewport height, no overflow
        Left  50% → logo panel (flex item, not fixed)
        Right 50% → flex column, header + scrollable tracks
        ════════════════════════════════════════════════════════
      */}
      <div style={{ display: 'flex', height: '100dvh', overflow: 'hidden', background: '#050505' }}>

        {/* ── LEFT 50% — logo panel, hidden on mobile ── */}
        <div style={{
          width: '50%', flexShrink: 0,
          background: '#020202',
          borderRight: '1px solid rgba(192,192,192,0.07)',
          display: 'none',
        }} className="left-panel">
          <NowPlaying
            track={tracks[index] ?? null}
            isPlaying={playing}
            totalTracks={tracks.length}
            currentIndex={index}
          />
        </div>

        {/* ── RIGHT 50% — header + track list (scrolls) ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

          {/* Mobile: compact sticky header */}
          <div className="mobile-header" style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '12px 16px',
            background: 'rgba(5,5,5,0.92)', backdropFilter: 'blur(20px)',
            borderBottom: '1px solid rgba(255,255,255,0.05)',
            flexShrink: 0,
          }}>
            <Image src="/logo.png" alt="AA" width={30} height={30} style={{ objectFit: 'contain' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', color: '#ccc', textTransform: 'uppercase' }}>
                Alvaro Arriagada
              </p>
              {playing && tracks[index] && (
                <p style={{ fontSize: 10, color: '#555', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {tracks[index].name}
                </p>
              )}
            </div>
            <button onClick={() => setShowUpload(true)} style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 12px', borderRadius: 8, border: 'none',
              background: 'linear-gradient(135deg,#555,#999)', color: '#000',
              fontSize: 11, fontWeight: 700, cursor: 'pointer',
            }}>
              <Upload size={11} /> Subir
            </button>
          </div>

          {/* Desktop: header bar */}
          <div className="desktop-header" style={{
            display: 'none', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 24px', flexShrink: 0,
            background: 'rgba(5,5,5,0.92)', backdropFilter: 'blur(20px)',
            borderBottom: '1px solid rgba(255,255,255,0.05)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 12px', borderRadius: 8,
              background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.04)',
              fontSize: 11, color: '#555' }}>
              <ListMusic size={11} /> <span>{tracks.length} tracks</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {Object.keys(shows).length > 0 && (
                <button onClick={() => setShowLoad(true)} style={btnGhost}>
                  <FolderOpen size={12} /> <span>Shows</span>
                </button>
              )}
              <button onClick={() => setShowSave(true)} style={btnGhost}>
                <Save size={12} /> <span>Guardar show</span>
              </button>
              <button onClick={() => setShowUpload(true)} style={btnSilver}>
                <Upload size={12} /> <span>Subir</span>
              </button>
            </div>
          </div>

          {/* Section label */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 24px 12px', flexShrink: 0 }}>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, transparent, rgba(255,255,255,.06))' }} />
            <span style={{ fontSize: 9, letterSpacing: '0.45em', color: '#2a2a2a', textTransform: 'uppercase' }}>Set List</span>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to left, transparent, rgba(255,255,255,.06))' }} />
          </div>

          {/* Track list — this div scrolls */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 16px 120px' }} className="track-scroll">
            {mounted ? (
              <TrackList
                tracks={tracks}
                currentIndex={index}
                isPlaying={playing}
                onPlay={handlePlay}
                onReorder={handleReorder}
                onDelete={handleDelete}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {STATIC_TRACKS.map((_, i) => (
                  <div key={i} style={{ height: 56, borderRadius: 12, background: 'rgba(255,255,255,.02)', animation: 'shimmer 1.2s ease-in-out infinite' }} />
                ))}
              </div>
            )}
          </div>

          {/* Mobile: show buttons */}
          <div className="mobile-shows" style={{
            display: 'flex', gap: 8, padding: '8px 16px 12px', flexShrink: 0,
          }}>
            {Object.keys(shows).length > 0 && (
              <button onClick={() => setShowLoad(true)} style={{ ...btnGhost, flex: 1, justifyContent: 'center' }}>
                <FolderOpen size={12} /> <span>Cargar show</span>
              </button>
            )}
            <button onClick={() => setShowSave(true)} style={{ ...btnGhost, flex: 1, justifyContent: 'center' }}>
              <Save size={12} /> <span>Guardar show</span>
            </button>
          </div>

        </div>{/* end right panel */}
      </div>{/* end flex root */}

      {/* ── PLAYER BAR — fixed, right half on desktop, full on mobile ── */}
      <AudioPlayer
        playlist={tracks}
        currentIndex={index}
        isPlaying={playing}
        onPlayPause={() => setPlaying(p => !p)}
        onNext={handleNext}
        onPrev={handlePrev}
        onEnded={handleEnded}
        onIndexChange={i => { setIndex(i); setPlaying(true) }}
      />

      {/* ── UPLOAD ── */}
      {showUpload && <UploadModal onClose={() => setShowUpload(false)} onTracksAdded={handleTracksAdded} />}

      {/* ── SAVE SHOW ── */}
      {showSave && (
        <div style={overlay} onClick={() => setShowSave(false)}>
          <div style={modal} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontSize: 15, fontWeight: 700, color: '#e0e0e0', marginBottom: 4 }}>Guardar Set List</h3>
            <p style={{ fontSize: 11, color: '#555', marginBottom: 16 }}>Guarda el orden actual como un show</p>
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
              <h3 style={{ fontSize: 15, fontWeight: 700, color: '#e0e0e0' }}>Mis Shows</h3>
              <button onClick={() => setShowLoad(false)} style={{ color: '#555', background: 'none', border: 'none', cursor: 'pointer' }}><X size={16} /></button>
            </div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
              {Object.keys(shows).map(name => (
                <div key={name} onClick={() => loadShow(name)}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', borderRadius: 12,
                    background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)', cursor: 'pointer' }}
                  className="show-item">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: '#ccc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</p>
                    <p style={{ fontSize: 10, color: '#444', marginTop: 2 }}>{shows[name].length} tracks</p>
                  </div>
                  <button onClick={e => { e.stopPropagation(); delShow(name) }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#333', padding: 6, borderRadius: 8 }}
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

      {/* ── Responsive styles ── */}
      <style>{`
        /* Desktop: show left panel, hide mobile elements */
        @media (min-width: 1024px) {
          .left-panel  { display: flex !important; height: 100%; }
          .desktop-header { display: flex !important; }
          .mobile-header  { display: none !important; }
          .mobile-shows   { display: none !important; }
          .track-scroll   { padding: 0 24px 120px !important; }
        }
        .show-item:hover { background: rgba(255,255,255,.06) !important; }
        .del-btn:hover   { color: #f87171 !important; background: rgba(248,113,113,0.1) !important; }
        @keyframes shimmer { 0%,100% { opacity:.4 } 50% { opacity:.8 } }
      `}</style>
    </>
  )
}

// ── style tokens ──────────────────────────────────────────────────────────────
const btnGhost: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6,
  padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
  background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)',
  color: '#666', fontSize: 11,
}
const btnSilver: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6,
  padding: '6px 14px', borderRadius: 8, cursor: 'pointer',
  background: 'linear-gradient(135deg,#555,#999)', border: 'none',
  color: '#000', fontSize: 12, fontWeight: 700,
}
const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 100,
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
  background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)',
}
const modal: React.CSSProperties = {
  width: '100%', maxWidth: 400, borderRadius: 20, padding: 24,
  background: '#0a0a0a', border: '1px solid rgba(192,192,192,0.1)',
  position: 'relative',
}
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '12px 16px', borderRadius: 12, marginBottom: 16,
  background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)',
  color: '#e0e0e0', fontSize: 13, outline: 'none', boxSizing: 'border-box',
}
