import { del, get, head, list, put } from '@vercel/blob'

// Backing tracks subidos desde el reproductor. Solo se usa en el servidor.
// Van en una tienda de Vercel Blob PRIVADA: sus archivos no se pueden abrir con un enlace,
// solo a través de /api/pistas/archivo, que exige la sesión del reproductor.
export const FILES_PREFIX = 'pistas/archivos/'
const DATA_PREFIX = 'pistas/datos/'
export const MAX_BYTES = 300 * 1024 * 1024
// Las funciones de Vercel no responden más de 4,5 MB: los archivos se entregan por partes.
export const CHUNK_BYTES = 4_000_000

export type PrivateTrack = {
  id: string
  name: string
  artist: string
  format: string      // mp3, wav, m4a, flac
  contentType: string
  size: number
  url: string         // dirección privada en Blob: nunca sale del servidor
  lufs?: number       // volumen percibido, medido en el navegador al subirla
  uploadedAt: string
}
export type PublicTrack = Omit<PrivateTrack, 'url'>

export class StorageMissing extends Error {}

// Vercel la crea al conectar la tienda privada con el prefijo PISTAS.
export const token = () => process.env.PISTAS_READ_WRITE_TOKEN ?? process.env.PISTAS_BLOB_READ_WRITE_TOKEN
function requireToken() {
  const value = token()
  if (!value) throw new StorageMissing()
  return value
}

export const ID = /^[0-9a-f-]{36}$/
const dataPath = (id: string) => `${DATA_PREFIX}${id}.json`

async function readJson(url: string): Promise<PrivateTrack | null> {
  const result = await get(url, { access: 'private', token: requireToken(), useCache: false })
  if (!result || result.statusCode !== 200) return null
  return JSON.parse(await new Response(result.stream).text())
}

export async function listTracks(): Promise<PrivateTrack[]> {
  const found: string[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix: DATA_PREFIX, cursor, token: requireToken() })
    found.push(...page.blobs.map(b => b.url))
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  const tracks = (await Promise.all(found.map(readJson))).filter(t => t !== null)
  return tracks.sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt))
}

export async function readTrack(id: string) {
  const { blobs } = await list({ prefix: dataPath(id), limit: 1, token: requireToken() })
  return blobs[0] ? readJson(blobs[0].url) : null
}

/** Revisa que el archivo exista en la tienda privada, en su carpeta, antes de guardarlo. */
export async function fileInfo(url: string) {
  const info = await head(url, { token: requireToken() })
  return info.pathname.startsWith(FILES_PREFIX) ? info : null
}

export async function saveTrack(track: PrivateTrack) {
  await put(dataPath(track.id), JSON.stringify(track), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    token: requireToken(),
  })
}

export async function deleteTrack(id: string) {
  const track = await readTrack(id)
  if (!track) return false
  // Primero los datos: si algo falla después, no queda una pista rota en la lista.
  await del(dataPath(id), { token: requireToken() })
  await del(track.url, { token: requireToken() })
  return true
}

/** Pide una parte del archivo privado. */
export function readPart(url: string, range: string | null) {
  return get(url, {
    access: 'private',
    token: requireToken(),
    headers: range ? { Range: range } : undefined,
  })
}

export function toPublic(track: PrivateTrack): PublicTrack {
  const copy: Partial<PrivateTrack> = { ...track }
  delete copy.url
  return copy as PublicTrack
}
