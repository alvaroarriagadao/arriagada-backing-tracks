import { del, list, put } from '@vercel/blob'
import type { Song, SongDoc } from '@/data/songs'

// Canciones y partituras subidas desde /canciones. Solo se usa en el servidor.
// Cada una es un JSON en Vercel Blob que apunta a sus archivos.
export const FILES_PREFIX = 'canciones/archivos/'
const ITEMS_PREFIX = 'canciones/datos/'

export type UploadItem =
  | { kind: 'song'; data: Song }
  | { kind: 'doc'; data: SongDoc }

const token = () => process.env.BLOB_READ_WRITE_TOKEN

async function readItem(url: string): Promise<UploadItem> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`No se pudo leer ${url}: ${response.status}`)
  return response.json()
}

// Si falla la lectura lanza un error a propósito: así Next conserva la última
// versión buena de la página en vez de publicarla sin las canciones subidas.
export async function readUploads(): Promise<{ songs: Song[]; docs: SongDoc[] }> {
  const songs: Song[] = []
  const docs: SongDoc[] = []
  if (!token()) return { songs, docs }

  const found: { url: string; uploadedAt: Date }[] = []
  let cursor: string | undefined
  do {
    const page = await list({ prefix: ITEMS_PREFIX, cursor, token: token() })
    found.push(...page.blobs)
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)

  found.sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime())
  for (const item of await Promise.all(found.map(blob => readItem(blob.url)))) {
    if (item.kind === 'song') songs.push({ ...item.data, uploaded: true })
    else docs.push({ ...item.data, uploaded: true })
  }
  return { songs, docs }
}

export async function saveUpload(item: UploadItem) {
  await put(`${ITEMS_PREFIX}${item.data.id}.json`, JSON.stringify(item), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    token: token(),
  })
}

export async function deleteUpload(id: string): Promise<boolean> {
  const { blobs } = await list({ prefix: `${ITEMS_PREFIX}${id}.json`, limit: 1, token: token() })
  if (!blobs.length) return false
  const item = await readItem(blobs[0].url)
  const files = item.kind === 'song' ? [item.data.url] : [...item.data.pages, ...(item.data.pdf ? [item.data.pdf] : [])]
  // Primero los datos: si algo falla después, no queda una canción rota en la página.
  await del(blobs[0].url, { token: token() })
  await del([...new Set(files)], { token: token() })
  return true
}
