import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'
import { FILES_PREFIX, deleteUpload, saveUpload, type UploadItem } from '@/lib/uploads'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

function denied(request: NextRequest) {
  return isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)
    ? null
    : NextResponse.json({ error: 'No autorizado' }, { status: 401 })
}

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

function isFile(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return /^https?:$/.test(url.protocol) && url.pathname.startsWith(`/${FILES_PREFIX}`)
  } catch {
    return false
  }
}

function parse(body: Record<string, unknown> | null): UploadItem | null {
  const name = text(body?.name, 80)
  if (!body || !name) return null
  const id = randomUUID()

  if (body.kind === 'song') {
    const { url, duration, peaks } = body
    if (!isFile(url) || !positive(duration)) return null
    if (!Array.isArray(peaks) || !peaks.length || peaks.length > 2000 || !peaks.every(positive)) return null
    return { kind: 'song', data: { id, name, version: text(body.version, 80), url, duration, peaks } }
  }

  if (body.kind === 'doc') {
    const { pdf, pages, pageSize } = body
    const song = text(body.song, 80)
    if (!song || !(pdf === null || isFile(pdf))) return null
    if (!Array.isArray(pages) || !pages.length || pages.length > 60 || !pages.every(isFile)) return null
    if (!Array.isArray(pageSize) || pageSize.length !== 2 || !pageSize.every(positive)) return null
    return {
      kind: 'doc',
      data: { id, song, name, detail: '', pdf, pages, pageSize: [pageSize[0], pageSize[1]] },
    }
  }
  return null
}

export async function POST(request: NextRequest) {
  const no = denied(request)
  if (no) return no
  const item = parse(await request.json().catch(() => null))
  if (!item) return NextResponse.json({ error: 'Faltan datos' }, { status: 400 })
  await saveUpload(item)
  revalidatePath('/canciones')
  return NextResponse.json({ ok: true, id: item.data.id })
}

export async function DELETE(request: NextRequest) {
  const no = denied(request)
  if (no) return no
  const id = request.nextUrl.searchParams.get('id') ?? ''
  if (!UUID.test(id)) return NextResponse.json({ error: 'No existe' }, { status: 400 })
  const found = await deleteUpload(id)
  revalidatePath('/canciones')
  return NextResponse.json({ ok: found }, { status: found ? 200 : 404 })
}
