import type { NextRequest } from 'next/server'
import { del } from '@vercel/blob'
import { ID, StorageMissing, deleteTrack, fileInfo, listTracks, readTrack, saveTrack, toPublic, token, type PrivateTrack } from '@/lib/private-tracks'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const FORMATS = new Set(['mp3', 'wav', 'm4a', 'flac'])
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const lufsOf = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > -70 && value < 5 ? Math.round(value * 10) / 10 : undefined)

function failed(error: unknown) {
  if (error instanceof StorageMissing) return reply({ error: 'missing' }, 503)
  console.error('pistas:', error instanceof Error ? error.message : error)
  return reply({ error: 'unavailable' }, 502)
}

// Todo exige la sesión del reproductor (también lo revisa proxy.ts).
const allowed = (request: NextRequest) => isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)

export async function GET(request: NextRequest) {
  if (!allowed(request)) return reply({ error: 'session' }, 401)
  try { return reply({ tracks: (await listTracks()).map(toPublic) }) } catch (error) { return failed(error) }
}

/** Guarda una pista que ya se subió, o actualiza su nombre o su medición de volumen. */
export async function POST(request: NextRequest) {
  if (!allowed(request)) return reply({ error: 'session' }, 401)
  const body = await request.json().catch(() => null)
  const id = text(body?.id, 36)
  if (!ID.test(id)) return reply({ error: 'invalid' }, 400)
  try {
    const old = await readTrack(id)
    if (old && typeof body.replaceUrl === 'string') {
      // Versión nivelada: reemplaza el archivo y borra el anterior para liberar espacio.
      const info = await fileInfo(body.replaceUrl).catch(() => null)
      if (!info || !info.contentType.startsWith('audio/') || info.url === old.url) return reply({ error: 'invalid' }, 400)
      const format = text(body.format, 5).toLowerCase()
      const next: PrivateTrack = {
        ...old,
        url: info.url, size: info.size, contentType: info.contentType,
        format: FORMATS.has(format) ? format : old.format,
        lufs: lufsOf(body.lufs) ?? old.lufs,
        uploadedAt: new Date().toISOString(), // cambia su ETag: los equipos bajan la versión nueva
      }
      await saveTrack(next)
      await del(old.url, { token: token() }).catch(error => console.error('pistas: archivo anterior', error instanceof Error ? error.message : error))
      return reply({ track: toPublic(next) })
    }
    if (old) {
      const lufs = lufsOf(body.lufs)
      const next: PrivateTrack = {
        ...old,
        name: text(body.name, 120) || old.name,
        artist: typeof body.artist === 'string' ? text(body.artist, 120) : old.artist,
        ...(lufs !== undefined ? { lufs } : {}),
      }
      await saveTrack(next)
      return reply({ track: toPublic(next) })
    }

    const name = text(body.name, 120)
    const format = text(body.format, 5).toLowerCase()
    if (!name || !FORMATS.has(format) || typeof body.url !== 'string') return reply({ error: 'invalid' }, 400)
    const info = await fileInfo(body.url).catch(() => null)
    if (!info || !info.contentType.startsWith('audio/')) return reply({ error: 'invalid' }, 400)
    const track: PrivateTrack = {
      id, name, format,
      artist: text(body.artist, 120),
      contentType: info.contentType,
      size: info.size,
      url: info.url,
      lufs: lufsOf(body.lufs),
      uploadedAt: new Date().toISOString(),
    }
    await saveTrack(track)
    return reply({ track: toPublic(track) })
  } catch (error) { return failed(error) }
}

export async function DELETE(request: NextRequest) {
  if (!allowed(request)) return reply({ error: 'session' }, 401)
  const id = request.nextUrl.searchParams.get('id') ?? ''
  if (!ID.test(id)) return reply({ error: 'invalid' }, 400)
  try { return (await deleteTrack(id)) ? reply({ ok: true }) : reply({ error: 'not-found' }, 404) } catch (error) { return failed(error) }
}
