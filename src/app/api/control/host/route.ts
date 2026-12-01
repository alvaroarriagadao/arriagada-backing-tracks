import type { NextRequest } from 'next/server'
import { closeLink, createCode, exchange, isLink, reply, replyError } from '@/lib/control'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'

// Lado del computador: exige la sesión del reproductor.
export async function POST(request: NextRequest) {
  if (!isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return reply({ error: 'session' }, 401)
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === 'code') return reply(await createCode())
    if (!isLink(body?.link)) return reply({ error: 'invalid' }, 400)
    if (body.action === 'sync') return reply({ doc: await exchange(body.link, 'host', body.doc) })
    if (body.action === 'close') { await closeLink(body.link); return reply({ ok: true }) }
    return reply({ error: 'invalid' }, 400)
  } catch (error) {
    return replyError(error)
  }
}
