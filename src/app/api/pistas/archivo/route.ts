import type { NextRequest } from 'next/server'
import { CHUNK_BYTES, ID, StorageMissing, readPart, readTrack, type PrivateTrack } from '@/lib/private-tracks'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'

// Entrega una pista privada por partes de hasta 4 MB. El reproductor pide las partes
// seguidas (y retoma desde donde quedó si se corta internet).
const headers = (track: { contentType: string }, extra: Record<string, string>) => ({
  'Content-Type': track.contentType,
  'Accept-Ranges': 'bytes',
  'Cache-Control': 'private, no-store',
  ...extra,
})

type Found = { track: PrivateTrack; status?: undefined } | { track?: undefined; status: number }

async function find(request: NextRequest): Promise<Found> {
  if (!isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return { status: 401 }
  const id = request.nextUrl.searchParams.get('id') ?? ''
  if (!ID.test(id)) return { status: 400 }
  const track = await readTrack(id)
  return track ? { track } : { status: 404 }
}

const etagOf = (track: { size: number; uploadedAt: string }) => `"${track.size}-${Date.parse(track.uploadedAt)}"`

export async function HEAD(request: NextRequest) {
  try {
    const found = await find(request)
    if (!found.track) return new Response(null, { status: found.status })
    const { track } = found
    return new Response(null, { headers: headers(track, { 'Content-Length': String(track.size), ETag: etagOf(track) }) })
  } catch (error) {
    return new Response(null, { status: error instanceof StorageMissing ? 503 : 502 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const found = await find(request)
    if (!found.track) return new Response(null, { status: found.status })
    const { track } = found
    const etag = etagOf(track)

    // Desde dónde: el pedido "bytes=N-" del reproductor. Si el archivo cambió (If-Range), desde 0.
    const asked = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '')
    const ifRange = request.headers.get('if-range')
    let start = asked && (!ifRange || ifRange === etag) ? Number(asked[1]) : 0
    if (start >= track.size) {
      return new Response(null, { status: 416, headers: headers(track, { 'Content-Range': `bytes */${track.size}` }) })
    }
    const wanted = asked?.[2] ? Number(asked[2]) : track.size - 1
    const end = Math.min(track.size - 1, wanted, start + CHUNK_BYTES - 1)
    if (end < start) start = 0

    const part = await readPart(track.url, `bytes=${start}-${end}`)
    if (!part || part.statusCode !== 200) return new Response(null, { status: 502 })
    const realRange = part.headers.get('content-range')
    if (part.headers.get('content-length') !== String(end - start + 1) || (realRange && !realRange.startsWith(`bytes ${start}-${end}/`))) {
      void part.stream.cancel()
      return new Response(null, { status: 502 }) // la tienda no entregó la parte pedida
    }
    return new Response(part.stream, {
      status: 206,
      headers: headers(track, {
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${track.size}`,
        ETag: etag,
      }),
    })
  } catch (error) {
    return new Response(null, { status: error instanceof StorageMissing ? 503 : 502 })
  }
}
