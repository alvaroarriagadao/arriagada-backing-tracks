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

// ── persistence ─────────────────────────────────────────────────────────────
const ORDER_KEY  = 'aa-order'
const HIDDEN_KEY = 'aa-hidden'
const SHOWS_KEY  = 'aa-shows'

type ShowMap = Record<string, string[]>  // showName → [trackId, ...]

function loadOrder(all: Track[]): Track[] {
  if (typeof window === 'undefined') return all
  try {
    const saved  = JSON.parse(localStorage.getItem(ORDER_KEY)  || '[]') as string[]
    const hidden = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') as string[]
    const hidSet = new Set(hidden)
    if (!saved.length) return all.filter(t => !hidSet.has(t.id))
    const map     = new Map(all.map(t => [t.id, t]))
    const ordered = saved.map(id => map.get(id)).filter(Boolean) as Track[]
    all.forEach(t => { if (!saved.includes(t.id)) ordered.push(t) })
    return ordered.filter(t => !hidSet.has(t.id))
  } catch { return all }
}

function saveOrder(tracks: Track[]) {
  localStorage.setItem(ORDER_KEY, JSON.stringify(tracks.map(t => t.id)))
}

function loadShows(): ShowMap {
  if (typeof window === 'undefined') return {}
  try { return JSON.parse(localStorage.getItem(SHOWS_KEY) || '{}') } catch { return {} }
}

function saveShows(shows: ShowMap) {
  localStorage.setItem(SHOWS_KEY, JSON.stringify(shows))
}

// ── component ────────────────────────────────────────────────────────────────
export default function Home() {
  const [allTracks, setAllTracks]     = useState<Track[]>(STATIC_TRACKS)
  const [tracks, setTracks]           = useState<Track[]>(STATIC_TRACKS)
  const [index, setIndex]             = useState(0)
  const [playing, setPlaying]         = useState(false)
  const [showUpload, setShowUpload]   = useState(false)
  const [showSaveShow, setShowSaveShow] = useState(false)
  const [showLoadShow, setShowLoadShow] = useState(false)
  const [showName, setShowName]       = useState('')
  const [shows, setShows]             = useState<ShowMap>({})
  const [mounted, setMounted]         = useState(false)

  // Load on mount: Supabase tracks + saved order + shows
  useEffect(() => {
    let combined = [...STATIC_TRACKS]

    supabase.from('tracks').select('*').order('position').then(({ data }) => {
      if (data?.length) {
        const dbTracks: Track[] = data.map(r => ({
          id: `db_${r.id}`, name: r.name, artist: '',
          url: r.file_url, format: r.format as 'mp3' | 'wav',
          source: 'uploaded' as const, storage_path: r.file_path,
        }))
        combined = [...combined, ...dbTracks]
        setAllTracks(combined)
      }
      setTracks(loadOrder(combined))
      setShows(loadShows())
      setMounted(true)
    })
  }, [])

  // ── handlers ────────────────────────────────────────────────────────────────
  const handlePlay = useCallback((i: number) => {
    if (i === index) setPlaying(p => !p)
    else { setIndex(i); setPlaying(true) }
  }, [index])

  const handleNext = useCallback(() => { setIndex(i => (i + 1) % tracks.length); setPlaying(true) }, [tracks.length])
  const handlePrev = useCallback(() => { setIndex(i => (i - 1 + tracks.length) % tracks.length); setPlaying(true) }, [tracks.length])
  const handleEnded = useCallback(() => { setIndex(i => (i + 1) % tracks.length); setPlaying(true) }, [tracks.length])

  const handleReorder = useCallback((reordered: Track[]) => {
    const playingId = tracks[index]?.id
    setTracks(reordered)
    saveOrder(reordered)
    if (playingId) {
      const newIdx = reordered.findIndex(t => t.id === playingId)
      if (newIdx !== -1) setIndex(newIdx)
    }
  }, [tracks, index])

  const handleDelete = useCallback(async (track: Track) => {
    // If uploaded → delete from Supabase
    if (track.source === 'uploaded' && track.storage_path) {
      await supabase.storage.from('backing-tracks').remove([track.storage_path])
      const realId = track.id.replace('db_', '')
      await supabase.from('tracks').delete().eq('id', realId)
    }
    // Always hide from view
    const hidden = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]') as string[]
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden, track.id]))

    const newTracks = tracks.filter(t => t.id !== track.id)
    const removedIdx = tracks.findIndex(t => t.id === track.id)
    setTracks(newTracks)
    saveOrder(newTracks)
    if (removedIdx <= index && index > 0) setIndex(i => i - 1)
    if (newTracks.length === 0) setPlaying(false)
  }, [tracks, index])

  const handleTracksAdded = useCallback((added: Track[]) => {
    setAllTracks(prev => [...prev, ...added])
    setTracks(prev => {
      const next = [...prev, ...added]
      saveOrder(next)
      return next
    })
    setShowUpload(false)
  }, [])

  // ── show management ─────────────────────────────────────────────────────────
  const saveShow = () => {
    if (!showName.trim()) return
    const updated = { ...shows, [showName.trim()]: tracks.map(t => t.id) }
    setShows(updated)
    saveShows(updated)
    setShowSaveShow(false)
    setShowName('')
  }

  const loadShow = (name: string) => {
    const ids  = shows[name]
    const map  = new Map(allTracks.map(t => [t.id, t]))
    const ordered = ids.map(id => map.get(id)).filter(Boolean) as Track[]
    setTracks(ordered)
    saveOrder(ordered)
    const playingId = tracks[index]?.id
    const newIdx = ordered.findIndex(t => t.id === playingId)
    setIndex(newIdx !== -1 ? newIdx : 0)
    setShowLoadShow(false)
  }

  const deleteShow = (name: string) => {
    const updated = { ...shows }
    delete updated[name]
    setShows(updated)
    saveShows(updated)
  }

  const showCount = Object.keys(shows).length

  return (
    <main className="min-h-screen bg-[#050505]">
      {/* ── HEADER ── */}
      <header className="sticky top-0 z-40 px-5 md:px-8"
        style={{ background: 'rgba(5,5,5,.9)', backdropFilter: 'blur(24px)', borderBottom: '1px solid rgba(255,255,255,.05)' }}>
        <div className="max-w-6xl mx-auto flex items-center justify-between py-3 gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <Image src="/logo.png" alt="AA" width={34} height={34} className="object-contain" priority />
            <div className="hidden sm:block">
              <p className="text-[12px] font-bold tracking-[0.2em] text-gray-300 uppercase">Alvaro Arriagada</p>
              <p className="text-[9px] text-gray-700 tracking-[0.3em] uppercase mt-0.5">Backing Tracks</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {/* Track counter */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] text-gray-600"
              style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
              <ListMusic size={11} />
              <span>{tracks.length}</span>
            </div>

            {/* Load show */}
            {showCount > 0 && (
              <button onClick={() => setShowLoadShow(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] text-gray-500 hover:text-gray-300 transition-all"
                style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
                <FolderOpen size={12} />
                <span className="hidden sm:inline">Shows</span>
              </button>
            )}

            {/* Save show */}
            <button onClick={() => setShowSaveShow(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] text-gray-500 hover:text-gray-300 transition-all"
              style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
              <Save size={12} />
              <span className="hidden sm:inline">Guardar show</span>
            </button>

            {/* Upload */}
            <button onClick={() => setShowUpload(true)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-[12px] font-semibold transition-all hover:brightness-110 active:scale-95"
              style={{ background: 'linear-gradient(135deg, #555, #999)', color: '#000' }}>
              <Upload size={12} />
              <span>Subir</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── BODY: 2-column layout ── */}
      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-6 pb-32 grid lg:grid-cols-[1fr,380px] gap-8 items-start">

        {/* LEFT: track list */}
        <div>
          {/* Section title */}
          <div className="flex items-center gap-3 mb-5">
            <div className="flex-1 h-px" style={{ background: 'linear-gradient(to right, transparent, rgba(255,255,255,.06))' }} />
            <span className="text-[10px] tracking-[0.35em] text-gray-700 uppercase">Set List</span>
            <div className="flex-1 h-px" style={{ background: 'linear-gradient(to left, transparent, rgba(255,255,255,.06))' }} />
          </div>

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

        {/* RIGHT: Now Playing panel — sticky */}
        <div className="hidden lg:block sticky top-20">
          <NowPlaying
            track={tracks[index] ?? null}
            isPlaying={playing}
            totalTracks={tracks.length}
            currentIndex={index}
          />
        </div>
      </div>

      {/* ── AUDIO PLAYER ── */}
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
      {showSaveShow && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowSaveShow(false)} />
          <div className="relative w-full max-w-sm rounded-2xl p-6 fade-up"
            style={{ background: '#0a0a0a', border: '1px solid rgba(192,192,192,0.1)' }}>
            <h3 className="text-[15px] font-bold text-gray-100 mb-1">Guardar Set List</h3>
            <p className="text-[11px] text-gray-600 mb-4">Guarda el orden actual como un show</p>
            <input
              type="text"
              placeholder="Ej: Show Santiago, Ensayo Viernes…"
              value={showName}
              onChange={e => setShowName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveShow()}
              autoFocus
              className="w-full px-4 py-3 rounded-xl text-[13px] text-gray-200 outline-none mb-4"
              style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.08)' }}
            />
            <div className="flex gap-3">
              <button onClick={() => setShowSaveShow(false)}
                className="flex-1 py-2.5 rounded-xl text-[13px] text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all">
                Cancelar
              </button>
              <button onClick={saveShow} disabled={!showName.trim()}
                className="flex-1 py-2.5 rounded-xl text-[13px] font-semibold disabled:opacity-40 transition-all"
                style={{ background: 'linear-gradient(135deg, #555, #999)', color: '#000' }}>
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── LOAD SHOW MODAL ── */}
      {showLoadShow && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowLoadShow(false)} />
          <div className="relative w-full max-w-sm rounded-2xl fade-up overflow-hidden"
            style={{ background: '#0a0a0a', border: '1px solid rgba(192,192,192,0.1)' }}>
            <div className="flex items-center justify-between px-5 py-4"
              style={{ borderBottom: '1px solid rgba(255,255,255,.05)' }}>
              <h3 className="text-[15px] font-bold text-gray-100">Mis Shows</h3>
              <button onClick={() => setShowLoadShow(false)} className="text-gray-600 hover:text-gray-300 transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="p-4 flex flex-col gap-2 max-h-80 overflow-y-auto">
              {Object.keys(shows).map(name => (
                <div key={name} className="flex items-center gap-2 px-3 py-3 rounded-xl group"
                  style={{ background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.04)' }}>
                  <button className="flex-1 text-left" onClick={() => loadShow(name)}>
                    <p className="text-[13px] font-semibold text-gray-300 group-hover:text-gray-100 transition-colors">{name}</p>
                    <p className="text-[10px] text-gray-700 mt-0.5">{shows[name].length} tracks</p>
                  </button>
                  <button onClick={() => deleteShow(name)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[#333] hover:text-red-400 hover:bg-red-400/10 transition-all">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
            <div className="px-4 pb-4">
              <button onClick={() => setShowLoadShow(false)}
                className="w-full py-2.5 rounded-xl text-[13px] text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
