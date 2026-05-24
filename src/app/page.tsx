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

// ── persistence ──────────────────────────────────────────────────────────────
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
function saveOrder(tracks: Track[]) {
  localStorage.setItem(ORDER_KEY, JSON.stringify(tracks.map(t => t.id)))
}
function loadShows(): ShowMap {
  try { return JSON.parse(localStorage.getItem(SHOWS_KEY) || '{}') } catch { return {} }
}
function saveShows(shows: ShowMap) {
  localStorage.setItem(SHOWS_KEY, JSON.stringify(shows))
}

// ── component ─────────────────────────────────────────────────────────────────
export default function Home() {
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

  useEffect(() => {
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
  }, [])

  const handlePlay = useCallback((i: number) => {
    if (i === index) setPlaying(p => !p)
    else { setIndex(i); setPlaying(true) }
  }, [index])

  const handleNext  = useCallback(() => { setIndex(i => (i + 1) % tracks.length); setPlaying(true) }, [tracks.length])
  const handlePrev  = useCallback(() => { setIndex(i => (i - 1 + tracks.length) % tracks.length); setPlaying(true) }, [tracks.length])
  const handleEnded = useCallback(() => { setIndex(i => (i + 1) % tracks.length); setPlaying(true) }, [tracks.length])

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

  // shows
  const saveShow = () => {
    if (!showName.trim()) return
    const u = { ...shows, [showName.trim()]: tracks.map(t => t.id) }
    setShows(u); saveShows(u); setShowSave(false); setShowName('')
  }
  const loadShow = (name: string) => {
    const ids = shows[name]
    const map = new Map(allTracks.map(t => [t.id, t]))
    const ord = ids.map(id => map.get(id)).filter(Boolean) as Track[]
    setTracks(ord); saveOrder(ord)
    const ni = ord.findIndex(t => t.id === tracks[index]?.id)
    setIndex(ni !== -1 ? ni : 0)
    setShowLoad(false)
  }
  const delShow = (name: string) => {
    const u = { ...shows }; delete u[name]; setShows(u); saveShows(u)
  }

  return (
    <>
      {/* ═══════════════════════════════════════════════════════
          LEFT PANEL — 50% fixed, full height, logo + now-playing
      ════════════════════════════════════════════════════════ */}
      <div className="hidden lg:flex fixed top-0 left-0 w-1/2 h-screen flex-col items-center justify-center"
        style={{ background: '#030303' }}>
        <NowPlaying
          track={tracks[index] ?? null}
          isPlaying={playing}
          totalTracks={tracks.length}
          currentIndex={index}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════
          RIGHT PANEL — 50% offset, scrollable, tracks + header
      ════════════════════════════════════════════════════════ */}
      <div className="lg:ml-[50%] min-h-screen flex flex-col"
        style={{ background: '#050505' }}>

        {/* ── MOBILE: compact logo strip ── */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-4 sticky top-0 z-40"
          style={{ background: 'rgba(5,5,5,0.92)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <Image src="/logo.png" alt="AA" width={32} height={32} className="object-contain" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold tracking-[0.2em] text-gray-300 uppercase">Alvaro Arriagada</p>
            {playing && tracks[index] && (
              <p className="text-[10px] text-gray-600 truncate mt-0.5">{tracks[index].name}</p>
            )}
          </div>
          {/* mobile upload */}
          <button onClick={() => setShowUpload(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold"
            style={{ background: 'linear-gradient(135deg, #555, #999)', color: '#000' }}>
            <Upload size={11} /><span>Subir</span>
          </button>
        </div>

        {/* ── DESKTOP header (within right panel) ── */}
        <div className="hidden lg:flex items-center justify-between px-6 py-4 sticky top-0 z-40"
          style={{ background: 'rgba(5,5,5,0.92)', backdropFilter: 'blur(20px)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
          <div className="flex items-center gap-2 text-[11px] text-gray-600"
            style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)', borderRadius: 8, padding: '6px 12px' }}>
            <ListMusic size={11} /><span>{tracks.length} tracks</span>
          </div>
          <div className="flex items-center gap-2">
            {Object.keys(shows).length > 0 && (
              <button onClick={() => setShowLoad(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] text-gray-500 hover:text-gray-200 transition-all"
                style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
                <FolderOpen size={12} /><span>Shows</span>
              </button>
            )}
            <button onClick={() => setShowSave(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] text-gray-500 hover:text-gray-200 transition-all"
              style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
              <Save size={12} /><span>Guardar show</span>
            </button>
            <button onClick={() => setShowUpload(true)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12px] font-semibold hover:brightness-110 active:scale-95 transition-all"
              style={{ background: 'linear-gradient(135deg, #555, #999)', color: '#000' }}>
              <Upload size={12} /><span>Subir</span>
            </button>
          </div>
        </div>

        {/* ── Section label ── */}
        <div className="flex items-center gap-3 mx-5 lg:mx-6 mt-5 mb-4">
          <div className="flex-1 h-px" style={{ background: 'linear-gradient(to right, transparent, rgba(255,255,255,.06))' }} />
          <span className="text-[9px] tracking-[0.45em] text-gray-700 uppercase">Set List</span>
          <div className="flex-1 h-px" style={{ background: 'linear-gradient(to left, transparent, rgba(255,255,255,.06))' }} />
        </div>

        {/* ── Track list ── */}
        <div className="flex-1 px-4 lg:px-6 pb-32">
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
            <div className="flex flex-col gap-2">
              {STATIC_TRACKS.map((_, i) => (
                <div key={i} className="h-14 rounded-xl animate-pulse"
                  style={{ background: 'rgba(255,255,255,.02)' }} />
              ))}
            </div>
          )}
        </div>

        {/* ── Mobile: shows buttons at bottom ── */}
        <div className="lg:hidden flex items-center gap-2 px-4 pb-4 pt-2">
          {Object.keys(shows).length > 0 && (
            <button onClick={() => setShowLoad(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] text-gray-500 flex-1 justify-center"
              style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
              <FolderOpen size={12} /><span>Cargar show</span>
            </button>
          )}
          <button onClick={() => setShowSave(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] text-gray-500 flex-1 justify-center"
            style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
            <Save size={12} /><span>Guardar show</span>
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════
          PLAYER BAR — fixed bottom, right-half on desktop
      ════════════════════════════════════════════════════════ */}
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

      {/* ── UPLOAD MODAL ── */}
      {showUpload && (
        <UploadModal onClose={() => setShowUpload(false)} onTracksAdded={handleTracksAdded} />
      )}

      {/* ── SAVE SHOW MODAL ── */}
      {showSave && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setShowSave(false)} />
          <div className="relative w-full max-w-sm rounded-2xl p-6 fade-up"
            style={{ background: '#0a0a0a', border: '1px solid rgba(192,192,192,0.1)' }}>
            <h3 className="text-[15px] font-bold text-gray-100 mb-1">Guardar Set List</h3>
            <p className="text-[11px] text-gray-600 mb-4">El orden actual de tracks se guardará como un show</p>
            <input
              autoFocus type="text" placeholder="Ej: Show Santiago, Ensayo Viernes…"
              value={showName} onChange={e => setShowName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveShow()}
              className="w-full px-4 py-3 rounded-xl text-[13px] text-gray-200 outline-none mb-4"
              style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)' }}
            />
            <div className="flex gap-3">
              <button onClick={() => setShowSave(false)}
                className="flex-1 py-2.5 rounded-xl text-[13px] text-gray-500 hover:text-gray-200 hover:bg-white/5 transition-all">
                Cancelar
              </button>
              <button onClick={saveShow} disabled={!showName.trim()}
                className="flex-1 py-2.5 rounded-xl text-[13px] font-semibold disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #555, #999)', color: '#000' }}>
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── LOAD SHOW MODAL ── */}
      {showLoad && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setShowLoad(false)} />
          <div className="relative w-full max-w-sm rounded-2xl overflow-hidden fade-up"
            style={{ background: '#0a0a0a', border: '1px solid rgba(192,192,192,0.1)' }}>
            <div className="flex items-center justify-between px-5 py-4"
              style={{ borderBottom: '1px solid rgba(255,255,255,.05)' }}>
              <h3 className="text-[15px] font-bold text-gray-100">Mis Shows</h3>
              <button onClick={() => setShowLoad(false)} className="text-gray-600 hover:text-gray-300 transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 flex flex-col gap-2 max-h-72 overflow-y-auto">
              {Object.keys(shows).map(name => (
                <div key={name} className="flex items-center gap-2 px-3 py-3 rounded-xl group cursor-pointer"
                  style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}
                  onClick={() => loadShow(name)}>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-gray-300 group-hover:text-gray-100 transition-colors truncate">{name}</p>
                    <p className="text-[10px] text-gray-700 mt-0.5">{shows[name].length} tracks</p>
                  </div>
                  <button onClick={e => { e.stopPropagation(); delShow(name) }}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-gray-700 hover:text-red-400 hover:bg-red-400/10 transition-all">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
            <div className="px-4 pb-4">
              <button onClick={() => setShowLoad(false)}
                className="w-full py-2.5 rounded-xl text-[13px] text-gray-500 hover:text-gray-200 hover:bg-white/5 transition-all">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
