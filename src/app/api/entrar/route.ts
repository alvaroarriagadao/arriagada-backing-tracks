import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, SESSION_SECONDS, createSession, isPasswordValid, isSessionValid } from '@/lib/session'

// Límite de intentos por conexión. Vive en la memoria de cada servidor de Vercel:
// frena a quien prueba claves, pero no reemplaza una contraseña difícil de adivinar.
const MAX_FAILS = 8
const WINDOW = 15 * 60 * 1000
const fails = new Map<string, { count: number; until: number }>()

export function GET(request: NextRequest) {
  return NextResponse.json(
    { ok: isSessionValid(request.cookies.get(SESSION_COOKIE)?.value) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(request: NextRequest) {
  const now = Date.now()
  for (const [key, entry] of fails) if (entry.until <= now) fails.delete(key)

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'desconocida'
  const entry = fails.get(ip) ?? { count: 0, until: now + WINDOW }
  if (entry.count >= MAX_FAILS) {
    return NextResponse.json({ ok: false }, { status: 429 })
  }
  // Se cuenta antes de revisar, para que los intentos simultáneos no se salten el límite.
  entry.count++
  fails.set(ip, entry)

  const body = await request.json().catch(() => null)
  const token = typeof body?.password === 'string' && isPasswordValid(body.password) ? createSession() : null
  if (!token) {
    await new Promise(resolve => setTimeout(resolve, 600))
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  fails.delete(ip)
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
