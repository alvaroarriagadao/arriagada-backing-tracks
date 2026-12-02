import type { Track } from '@/types/track'

// Pistas subidas desde el reproductor. Se recuerdan en este equipo por si al abrir la
// página no hay internet: así siguen en el set list y suenan desde su copia guardada.
export type ServerTrack = {
  id: string; name: string; artist: string; format: string; contentType: string
  size: number; lufs?: number; uploadedAt: string
}

const KEY = 'aa-subidas'
export const UPLOADED_PREFIX = '/api/pistas/archivo'

export const fromServer = (t: ServerTrack): Track => ({
  id: `u_${t.id}`,
  name: t.name,
  artist: t.artist,
  url: `${UPLOADED_PREFIX}?id=${t.id}`,
  format: t.format,
  mime: t.contentType,
  source: 'uploaded',
  storage_path: t.id,
  lufs: t.lufs,
})

export function readSaved(): Track[] {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as ServerTrack[]).map(fromServer) } catch { return [] }
}

export function saveList(tracks: Track[]) {
  const list: ServerTrack[] = tracks.filter(t => t.source === 'uploaded' && t.storage_path).map(t => ({
    id: t.storage_path!, name: t.name, artist: t.artist, format: t.format,
    contentType: t.mime ?? 'audio/mpeg', size: 0, lufs: t.lufs, uploadedAt: '',
  }))
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* sin almacenamiento */ }
}

/** null: no se pudo consultar (sin internet); se usa la lista guardada. */
export async function fetchUploaded(): Promise<Track[] | null> {
  try {
    const res = await fetch('/api/pistas', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (!res.ok) return res.status === 503 ? [] : null
    return ((await res.json()) as { tracks: ServerTrack[] }).tracks.map(fromServer)
  } catch { return null }
}
