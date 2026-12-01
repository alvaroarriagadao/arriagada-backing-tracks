import { NextResponse, type NextRequest } from 'next/server'
import { createLimiter } from '@/lib/attempts'
import { SESSION_COOKIE, SESSION_SECONDS, createSession, isPasswordValid, isSessionValid } from '@/lib/session'

const attempt = createLimiter(8, 15 * 60 * 1000)

export function GET(request: NextRequest) {
  return NextResponse.json(
    { ok: isSessionValid(request.cookies.get(SESSION_COOKIE)?.value) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(request: NextRequest) {
  const tries = attempt(request)
  if (tries.blocked) return NextResponse.json({ ok: false }, { status: 429 })

  const body = await request.json().catch(() => null)
  const token = typeof body?.password === 'string' && isPasswordValid(body.password) ? createSession() : null
  if (!token) {
    await new Promise(resolve => setTimeout(resolve, 600))
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  tries.clear()
  const response = NextResponse.json({ ok: true })
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_SECONDS,
  })
  return response
}
