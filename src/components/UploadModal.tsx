'use client'

import { useState, useRef, useCallback } from 'react'
import { X, Upload, FileAudio, CheckCircle, AlertCircle, Loader } from 'lucide-react'
import { supabase } from '@/lib/supabase'

interface UploadModalProps {
  onClose: () => void
  onUploaded: () => void
}

interface FileItem {
  file: File
  status: 'pending' | 'uploading' | 'done' | 'error'
  progress: number
  error?: string
}

export default function UploadModal({ onClose, onUploaded }: UploadModalProps) {
  const [files, setFiles] = useState<FileItem[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const addFiles = (newFiles: FileList | null) => {
    if (!newFiles) return
    const valid = Array.from(newFiles).filter(f =>
      f.type.startsWith('audio/') || f.name.endsWith('.mp3') || f.name.endsWith('.wav')
    )
    setFiles(prev => [
      ...prev,
      ...valid.map(f => ({ file: f, status: 'pending' as const, progress: 0 })),
    ])
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    addFiles(e.dataTransfer.files)
  }, [])

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true) }
  const handleDragLeave = () => setIsDragging(false)

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index))
  }

  const cleanName = (filename: string) =>
    filename
      .replace(/\.(mp3|wav|ogg|flac)$/i, '')
      .replace(/^\d+\s*[-–]?\s*/, '')
      .trim()

  const uploadAll = async () => {
    if (files.length === 0) return
    setUploading(true)

    for (let i = 0; i < files.length; i++) {
      const item = files[i]
      if (item.status === 'done') continue

      setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'uploading', progress: 10 } : f))

      try {
        const ext = item.file.name.split('.').pop()?.toLowerCase() || 'mp3'
        const safeName = item.file.name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9._-]/g, '')
        const filePath = `tracks/${Date.now()}_${safeName}`

        const { error: storageError } = await supabase.storage
          .from('backing-tracks')
          .upload(filePath, item.file, { cacheControl: '3600', upsert: false })

        if (storageError) throw storageError

        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, progress: 60 } : f))

        const { data: urlData } = supabase.storage.from('backing-tracks').getPublicUrl(filePath)

        await supabase.from('tracks').insert({
          name: cleanName(item.file.name),
          file_path: filePath,
          file_url: urlData.publicUrl,
          file_size: item.file.size,
          format: ext,
          position: 9999,
        })

        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'done', progress: 100 } : f))
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Upload failed'
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'error', error: msg } : f))
      }
    }

    setUploading(false)
    onUploaded()
  }

  const allDone = files.length > 0 && files.every(f => f.status === 'done')

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div
        className="relative w-full max-w-lg rounded-2xl overflow-hidden fade-in-up"
        style={{ background: '#0d0d0d', border: '1px solid rgba(192,192,192,0.12)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h2 className="text-base font-semibold text-gray-100">Subir Backing Tracks</h2>
            <p className="text-xs text-gray-500 mt-0.5">MP3 y WAV soportados</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-600 hover:text-gray-300 hover:bg-white/5 transition-all">
            <X size={18} />
          </button>
        </div>

        {/* Drop zone */}
        <div className="p-6">
          <div
            onClick={() => inputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className="relative rounded-xl border-2 border-dashed transition-all cursor-pointer py-10 flex flex-col items-center gap-3"
            style={{
              borderColor: isDragging ? 'rgba(192,192,192,0.5)' : 'rgba(192,192,192,0.15)',
              background: isDragging ? 'rgba(192,192,192,0.05)' : 'rgba(255,255,255,0.02)',
            }}
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(192,192,192,0.08)' }}
            >
              <Upload size={24} color="#888" />
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-300">Arrastra archivos aquí o haz clic</p>
              <p className="text-xs text-gray-600 mt-1">MP3, WAV — sin límite de tamaño</p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="audio/mp3,audio/mpeg,audio/wav,audio/wave,.mp3,.wav"
              multiple
              className="hidden"
              onChange={e => addFiles(e.target.files)}
            />
          </div>

          {/* File list */}
          {files.length > 0 && (
            <div className="mt-4 flex flex-col gap-2 max-h-56 overflow-y-auto">
              {files.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}
                >
                  <FileAudio size={16} color="#666" className="shrink-0" />
                  <div className="flex-1 overflow-hidden">
                    <p className="text-xs text-gray-300 truncate">{item.file.name}</p>
                    {item.status === 'uploading' && (
                      <div className="mt-1 h-1 bg-[#222] rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-gray-600 to-gray-400 rounded-full transition-all" style={{ width: `${item.progress}%` }} />
                      </div>
                    )}
                    {item.status === 'error' && <p className="text-xs text-red-400 mt-0.5">{item.error}</p>}
                  </div>
                  <div className="shrink-0">
                    {item.status === 'pending' && (
                      <button onClick={() => removeFile(i)} className="text-gray-700 hover:text-red-400 transition-colors">
                        <X size={14} />
                      </button>
                    )}
                    {item.status === 'uploading' && <Loader size={14} color="#888" className="animate-spin" />}
                    {item.status === 'done' && <CheckCircle size={14} color="#4ade80" />}
                    {item.status === 'error' && <AlertCircle size={14} color="#f87171" />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-sm text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all"
          >
            {allDone ? 'Cerrar' : 'Cancelar'}
          </button>
          {!allDone && (
            <button
              onClick={uploadAll}
              disabled={uploading || files.length === 0}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-all disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg, #888, #c0c0c0)', color: '#000' }}
            >
              {uploading ? 'Subiendo...' : `Subir ${files.length > 0 ? `(${files.length})` : ''}`}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
