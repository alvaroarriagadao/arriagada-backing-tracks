'use client'

import { useState, useRef, useCallback } from 'react'
import { X, Upload, FileAudio, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Track } from '@/types/track'

interface Props {
  onClose: () => void
  onTracksAdded: (tracks: Track[]) => void
}

interface FileItem {
  file: File
  status: 'pending' | 'uploading' | 'done' | 'error'
  error?: string
}

function cleanName(filename: string) {
  return filename
    .replace(/\.(mp3|wav|ogg|flac)$/i, '')
    .replace(/^\d+\s*[-–_]?\s*/, '')
    .trim()
}

function getMime(ext: string) {
  return ext === 'wav' ? 'audio/wav' : 'audio/mpeg'
}

export default function UploadModal({ onClose, onTracksAdded }: Props) {
  const [files, setFiles]       = useState<FileItem[]>([])
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy]         = useState(false)
  const inputRef                = useRef<HTMLInputElement>(null)

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const valid = Array.from(list).filter(f =>
      /\.(mp3|wav)$/i.test(f.name) || f.type.startsWith('audio/')
    )
    setFiles(prev => [...prev, ...valid.map(f => ({ file: f, status: 'pending' as const }))])
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files)
  }, [])

  const uploadAll = async () => {
    if (!files.length || busy) return
    setBusy(true)
    const added: Track[] = []

    for (let i = 0; i < files.length; i++) {
      if (files[i].status === 'done') continue
      setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'uploading' } : f))

      try {
        const { file } = files[i]
        const ext  = file.name.split('.').pop()?.toLowerCase() || 'mp3'
        const safe = file.name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9._-]/g, '')
        const path = `tracks/${Date.now()}_${safe}`

        const { error: upErr } = await supabase.storage
          .from('backing-tracks')
          .upload(path, file, { contentType: getMime(ext), cacheControl: '3600', upsert: false })

        if (upErr) throw upErr

        const { data: { publicUrl } } = supabase.storage.from('backing-tracks').getPublicUrl(path)

        const { data: row, error: dbErr } = await supabase.from('tracks').insert({
          name: cleanName(file.name), file_path: path, file_url: publicUrl,
          file_size: file.size, format: ext, position: 9999,
        }).select().single()

        if (dbErr) throw dbErr

        added.push({
          id: `db_${row.id}`,
          name: row.name,
          artist: '',
          url: publicUrl,
          format: ext as 'mp3' | 'wav',
          source: 'uploaded',
          storage_path: path,
        })

        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'done' } : f))
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Error al subir'
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error', error: msg } : f))
      }
    }

    setBusy(false)
    if (added.length) onTracksAdded(added)
  }

  const allDone = files.length > 0 && files.every(f => f.status === 'done')

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-md rounded-2xl fade-up overflow-hidden"
        style={{ background: '#0a0a0a', border: '1px solid rgba(192,192,192,0.1)' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h2 className="text-[15px] font-bold text-gray-100">Subir Backing Tracks</h2>
            <p className="text-[11px] text-gray-600 mt-0.5">MP3 o WAV · máx 100 MB por archivo</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-600 hover:text-gray-300 hover:bg-white/5 transition-all">
            <X size={17} />
          </button>
        </div>

        {/* Drop zone */}
        <div className="p-5">
          <div
            onClick={() => inputRef.current?.click()}
            onDrop={onDrop}
            onDragOver={e => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            className="rounded-xl border-2 border-dashed py-8 flex flex-col items-center gap-3 cursor-pointer transition-all"
            style={{
              borderColor: dragging ? 'rgba(192,192,192,0.4)' : 'rgba(192,192,192,0.1)',
              background:  dragging ? 'rgba(192,192,192,0.04)' : 'rgba(255,255,255,0.01)',
            }}
          >
            <div className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(192,192,192,0.07)' }}>
              <Upload size={20} color="#666" />
            </div>
            <p className="text-[13px] text-gray-400">Arrastra o haz clic para seleccionar</p>
            <input ref={inputRef} type="file" accept=".mp3,.wav,audio/*" multiple className="hidden"
              onChange={e => addFiles(e.target.files)} />
          </div>

          {/* File list */}
          {files.length > 0 && (
            <div className="mt-4 flex flex-col gap-2 max-h-48 overflow-y-auto">
              {files.map((item, i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.04)' }}>
                  <FileAudio size={15} color="#555" className="shrink-0" />
                  <div className="flex-1 overflow-hidden">
                    <p className="text-[12px] text-gray-300 truncate">{item.file.name}</p>
                    <p className="text-[10px] text-gray-700">{(item.file.size / 1024 / 1024).toFixed(1)} MB</p>
                    {item.status === 'error' && <p className="text-[11px] text-red-400 mt-0.5">{item.error}</p>}
                  </div>
                  <div className="shrink-0">
                    {item.status === 'pending'   && <button onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))}
                      className="text-gray-700 hover:text-red-400 transition-colors"><X size={13} /></button>}
                    {item.status === 'uploading' && <Loader2 size={14} color="#888" className="animate-spin" />}
                    {item.status === 'done'      && <CheckCircle size={14} color="#4ade80" />}
                    {item.status === 'error'     && <AlertCircle size={14} color="#f87171" />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-[13px] text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all">
            {allDone ? 'Cerrar' : 'Cancelar'}
          </button>
          {!allDone && (
            <button onClick={uploadAll} disabled={busy || !files.length}
              className="flex-1 py-2.5 rounded-xl text-[13px] font-semibold transition-all disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg, #666, #aaa)', color: '#000' }}>
              {busy ? 'Subiendo…' : `Subir ${files.length ? `(${files.length})` : ''}`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
