'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import {
  Lock, Minus, Pause, Play, Plus, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX, X,
} from 'lucide-react'
import type { Song, SongDoc } from '@/data/songs'
import { formatTime } from '@/lib/format-time'
import { applyOrder, readOrder, subscribeOrder, writeOrder } from '@/lib/song-order'
import LogoLoop from './LogoLoop'
import SongList from './SongList'
import ScoreViewer from './ScoreViewer'
import Waveform from './Waveform'
import css from './canciones.module.css'

// Se descarga solo al abrirlo: los músicos no lo necesitan
const UploadPanel = dynamic(() => import('./UploadPanel'), { ssr: false })

const MIN_RATE = 50
const MAX_RATE = 150
const RATE_STEP = 5
const MIN_LOOP = 0.5 // segundos

type Loop = { a: number | null; b: number | null }
const NO_LOOP: Loop = { a: null, b: null }

interface Props {
  catalog: Song[]
  docs: SongDoc[]
}

export default function SongBook({ catalog, docs }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const lastTime = useRef(0)

  const savedOrder = useSyncExternalStore(subscribeOrder, readOrder, () => '')
  const songs = useMemo(() => applyOrder(catalog, savedOrder), [catalog, savedOrder])

  const [currentId, setCurrentId] = useState(catalog[0].id)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [time, setTime] = useState(0)
  const [rate, setRate] = useState(100)
  const [loop, setLoop] = useState<Loop>(NO_LOOP)
  const [repeat, setRepeat] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [tab, setTab] = useState<'songs' | 'score'>('songs')

  const song = catalog.find(s => s.id === currentId) ?? catalog[0]
  const { duration } = song

  const play = useCallback(() => {
    audioRef.current?.play().catch((err: DOMException) => {
      // AbortError solo significa que se cambió de canción o se pausó antes de empezar.
      if (err.name !== 'AbortError') setPlaying(false)
    })
  }, [])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.error) { setFailed(false); audio.load() }
    if (audio.paused) play()
    else audio.pause()
  }, [play])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio) return
    const target = Math.min(duration - 0.1, Math.max(0, seconds))
    audio.currentTime = target
    lastTime.current = target
    setTime(target)
  }, [duration])

  const skip = useCallback((delta: number) => {
    if (audioRef.current) seek(audioRef.current.currentTime + delta)
  }, [seek])

  const start = useCallback((id: string) => {
    const audio = audioRef.current
    const next = catalog.find(s => s.id === id)
    if (!audio || !next) return
    lastTime.current = 0
    setCurrentId(id)
    setTime(0)
    setLoop(NO_LOOP)
    setFailed(false)
    audio.src = next.url
    play()
  }, [catalog, play])

  const pick = useCallback((id: string) => {
    if (id === currentId) toggle()
    else start(id)
  }, [currentId, start, toggle])

  const step = useCallback((dir: 1 | -1) => {
    const i = songs.findIndex(s => s.id === currentId)
    if (shuffle && dir === 1) {
      const others = songs.filter(s => s.id !== currentId)
      start(others[Math.floor(Math.random() * others.length)].id)
      return
    }
    start(songs[(i + dir + songs.length) % songs.length].id)
  }, [songs, currentId, shuffle, start])

  const previous = useCallback(() => {
    // Como en cualquier reproductor: primero vuelve al inicio, después a la anterior.
    if (audioRef.current && audioRef.current.currentTime > 3) seek(0)
    else step(-1)
  }, [seek, step])

  const changeRate = useCallback((value: number) => {
    setRate(Math.min(MAX_RATE, Math.max(MIN_RATE, value)))
  }, [])

  const markA = useCallback(() => {
    const t = audioRef.current?.currentTime ?? 0
    setLoop(l => ({ a: t, b: l.b !== null && l.b - t >= MIN_LOOP ? l.b : null }))
  }, [])

  const markB = useCallback(() => {
    const t = Math.min(audioRef.current?.currentTime ?? 0, duration - 0.2)
    const from = loop.a ?? 0
    if (t - from < MIN_LOOP) return
    setLoop({ a: from, b: t })
    seek(from)
  }, [duration, loop.a, seek])

  // Actualiza la posición y, si hay un tramo A–B, vuelve a A al cruzar B.
  // Solo al cruzarlo: si el músico salta más allá de B, la canción sigue normal.
  const tick = useCallback(() => {
    const audio = audioRef.current
    if (!audio || audio.seeking) return
    const now = audio.currentTime
    if (loop.a !== null && loop.b !== null && lastTime.current < loop.b && now >= loop.b) {
      seek(loop.a)
      return
    }
    lastTime.current = now
    setTime(now)
  }, [loop, seek])

  const onEnded = () => {
    if (loop.a !== null && loop.b !== null && lastTime.current < loop.b) { seek(loop.a); play() }
    else if (repeat) { seek(0); play() }
    else step(1)
  }

  // Carga la primera canción y, si la que suena se borró de la página, vuelve a ella.
  const { id: songId, url: songUrl } = song
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || audio.getAttribute('src') === songUrl) return
    const replaced = audio.hasAttribute('src')
    audio.src = songUrl
    if (replaced) {
      lastTime.current = 0
      setCurrentId(songId)
      setTime(0)
      setLoop(NO_LOOP)
      setPlaying(false)
    }
  }, [songId, songUrl])

  useEffect(() => {
    if (!playing) return
    let frame = requestAnimationFrame(function loopFrame() {
      tick()
      frame = requestAnimationFrame(loopFrame)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, tick])

  // Cambia la velocidad sin cambiar el tono. defaultPlaybackRate la conserva al cambiar de canción.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.preservesPitch = true
    ;(audio as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true
    audio.defaultPlaybackRate = rate / 100
    audio.playbackRate = rate / 100
  }, [rate])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volume
    audio.muted = muted
  }, [volume, muted])

  // Controles en la pantalla de bloqueo del celular y en los audífonos.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.version ? `${song.name} (${song.version})` : song.name,
      artist: 'Alvaro Arriagada',
      artwork: [{ src: '/songs/logo-600.jpg', sizes: '600x600', type: 'image/jpeg' }],
    })
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', play],
      ['pause', () => audioRef.current?.pause()],
      ['seekbackward', () => skip(-5)],
      ['seekforward', () => skip(5)],
      ['previoustrack', previous],
      ['nexttrack', () => step(1)],
      ['seekto', d => { if (d.seekTime != null) seek(d.seekTime) }],
    ]
    for (const [action, handler] of actions) {
      try { navigator.mediaSession.setActionHandler(action, handler) } catch { /* acción no soportada */ }
    }
  }, [song, play, skip, previous, step, seek])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement
      if (target.closest('input, dialog')) return
      if (e.key === ' ') {
        if (target.closest('button, a')) return
        toggle()
      }
      else if (e.key === 'ArrowLeft') skip(-5)
      else if (e.key === 'ArrowRight') skip(5)
      else if (e.key === 'a' || e.key === 'A') markA()
      else if (e.key === 'b' || e.key === 'B') markB()
      else if (e.key === 'Escape') setLoop(NO_LOOP)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, skip, markA, markB])

  const canMarkB = time - (loop.a ?? 0) >= MIN_LOOP

  return (
    <div
      className={css.page}
      data-tab={tab}
      // Con el mouse los botones no toman el foco, así la barra espaciadora siempre reproduce o pausa.
      onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault() }}
    >
      <header className={css.header}>
        <LogoLoop className={css.headerVideo} smallOnly />
        <Image src="/songs/emblema.webp" alt="" width={460} height={330} priority className={css.emblem} />
        <div className={css.headerText}>
          <h1>Alvaro Arriagada</h1>
          <p>Canciones para sacar</p>
        </div>
      </header>

      <nav className={css.tabs} aria-label="Secciones">
        <button type="button" aria-pressed={tab === 'songs'} onClick={() => setTab('songs')}>Canciones</button>
        <button type="button" aria-pressed={tab === 'score'} onClick={() => setTab('score')}>Partituras</button>
      </nav>

      <section className={css.left} aria-label="Canciones">
        <SongList songs={songs} docs={docs} currentId={currentId} playing={playing} onPick={pick} onReorder={writeOrder} />
        {savedOrder && (
          <button type="button" className={css.reset} onClick={() => writeOrder([])}>
            Volver al orden original
          </button>
        )}
        <button type="button" className={css.add} onClick={() => setUploading(true)}>
          <Lock size={18} /> Agregar canción o partitura
        </button>
      </section>

      <main className={css.right}>
        <ScoreViewer song={song} allDocs={docs} />
      </main>

      <footer className={css.dock} aria-label="Reproductor">
        <div className={css.now}>
          <p className={css.nowTitle}>
            <strong>{song.name}</strong>
            {song.version && <span>{song.version}</span>}
          </p>
          {failed
            ? <p className={css.error} role="alert">No se pudo cargar. Revisa tu conexión y toca reproducir.</p>
            : <p className={css.clock}><strong>{formatTime(time)}</strong> / {formatTime(duration)}</p>}
        </div>

        <Waveform peaks={song.peaks} duration={duration} time={time} a={loop.a} b={loop.b} onSeek={seek} />

        <div className={css.controls}>
          <div className={css.tempo} role="group" aria-label="Tempo" data-on={rate !== 100 || undefined}>
            <button type="button" aria-label="Más lento" title="Más lento" disabled={rate <= MIN_RATE}
              onClick={() => changeRate(rate - RATE_STEP)}><Minus size={22} /></button>
            <button type="button" className={css.tempoValue} title="Volver al tempo original"
              aria-label={`Tempo ${rate}%. Volver al tempo original`} onClick={() => changeRate(100)}>
              <span>Tempo</span>
              <strong>{rate}%</strong>
            </button>
            <button type="button" aria-label="Más rápido" title="Más rápido" disabled={rate >= MAX_RATE}
              onClick={() => changeRate(rate + RATE_STEP)}><Plus size={22} /></button>
          </div>

          <div className={css.transport}>
            <button type="button" onClick={previous} aria-label="Canción anterior" title="Canción anterior">
              <SkipBack size={24} fill="currentColor" />
            </button>
            <button type="button" onClick={() => skip(-15)} aria-label="Retroceder 15 segundos">−15</button>
            <button type="button" onClick={() => skip(-5)} aria-label="Retroceder 5 segundos">−5</button>
            <button type="button" className={css.play} onClick={toggle}
              aria-label={playing ? 'Pausar' : 'Reproducir'} data-loading={(loading && playing) || undefined}>
              {playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}
            </button>
            <button type="button" onClick={() => skip(5)} aria-label="Adelantar 5 segundos">+5</button>
            <button type="button" onClick={() => skip(15)} aria-label="Adelantar 15 segundos">+15</button>
            <button type="button" onClick={() => step(1)} aria-label="Canción siguiente" title="Canción siguiente">
              <SkipForward size={24} fill="currentColor" />
            </button>
          </div>

          <div className={css.extras}>
            <div className={css.loop} role="group" aria-label="Repetir un tramo">
              <button type="button" onClick={markA} data-on={loop.a !== null || undefined}
                title="Marca dónde empieza el tramo que quieres repetir">
                <span>Inicio</span><strong>{loop.a !== null ? formatTime(loop.a) : 'A'}</strong>
              </button>
              <button type="button" onClick={markB} disabled={!canMarkB && loop.b === null}
                data-on={loop.b !== null || undefined}
                title="Marca dónde termina y el tramo se repite">
                <span>Fin</span><strong>{loop.b !== null ? formatTime(loop.b) : 'B'}</strong>
              </button>
              {loop.a !== null && (
                <button type="button" className={css.loopClear} onClick={() => setLoop(NO_LOOP)}
                  aria-label="Quitar el tramo" title="Quitar el tramo"><X size={20} /></button>
              )}
            </div>
            <button type="button" className={css.toggle} aria-pressed={repeat} onClick={() => setRepeat(r => !r)}
              aria-label="Repetir la canción" title="Repetir la canción"><Repeat1 size={22} /></button>
            <button type="button" className={`${css.toggle} ${css.wideOnly}`} aria-pressed={shuffle}
              onClick={() => setShuffle(s => !s)} aria-label="Orden aleatorio" title="Orden aleatorio">
              <Shuffle size={22} />
            </button>
            <div className={`${css.volume} ${css.wideOnly}`}>
              <button type="button" onClick={() => setMuted(m => !m)}
                aria-label={muted ? 'Activar sonido' : 'Silenciar'} title={muted ? 'Activar sonido' : 'Silenciar'}>
                {muted || volume === 0 ? <VolumeX size={22} /> : <Volume2 size={22} />}
              </button>
              <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} aria-label="Volumen"
                onChange={e => { setVolume(Number(e.target.value)); setMuted(false) }} />
            </div>
          </div>
        </div>
      </footer>

      {uploading && <UploadPanel catalog={catalog} docs={docs} onClose={() => setUploading(false)} />}

      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onCanPlay={() => setLoading(false)}
        onTimeUpdate={tick}
        onSeeked={tick}
        onEnded={onEnded}
        onError={() => { setFailed(true); setPlaying(false); setLoading(false) }}
      />
    </div>
  )
}
