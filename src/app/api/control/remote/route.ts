import type { NextRequest } from 'next/server'
import { createLimiter } from '@/lib/attempts'
import {
  CONTROL_COOKIE, CONTROL_SECONDS, createPass, exchange, readPass, redeemCode, reply, replyError,
} from '@/lib/control'

const attempt = createLimiter(8, 15 * 60 * 1000)

// Lado del celular: es una ruta pública, pero sin un código vigente no entrega nada.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === 'pair') {
      const tries = attempt(request)
      if (tries.blocked) return reply({ error: 'attempts' }, 429)
      const link = await redeemCode(body.code)
      const pass = link && createPass(link)
      if (!pass) return reply({ error: 'code' }, 401)
      tries.clear()
      const response = reply({ ok: true })
      response.cookies.set(CONTROL_COOKIE, pass, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/api/control/remote',
        maxAge: CONTROL_SECONDS,
      })
      return response
    }

    const link = readPass(request.cookies.get(CONTROL_COOKIE)?.value)
    if (!link) return reply({ error: 'pass' }, 401)
    if (body?.action === 'sync') return reply({ doc: await exchange(link, 'remote', body.doc) })
    return reply({ error: 'invalid' }, 400)
  } catch (error) {
    return replyError(error)
  }
}
