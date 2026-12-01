import { createHmac, timingSafeEqual } from 'node:crypto'

// Sesión del reproductor privado. Solo se usa en el servidor.
// Necesita APP_PASSWORD y SESSION_SECRET; si falta alguna, nadie puede entrar.
export const SESSION_COOKIE = 'aa_sesion'
export const SESSION_SECONDS = 60 * 60 * 24 * 30

// El prefijo de cada valor (clave:, sesion:, control:) evita que una firma sirva para otra cosa.
export function hmac(value: string): Buffer | null {
  const password = process.env.APP_PASSWORD
  const secret = process.env.SESSION_SECRET
  if (!password || !secret) return null
  // La contraseña es parte de la firma: al cambiarla se cierran todas las sesiones.
  return createHmac('sha256', `${secret}\n${password}`).update(value).digest()
}

export function isPasswordValid(input: string): boolean {
  const given = hmac(`clave:${input}`)
  const expected = hmac(`clave:${process.env.APP_PASSWORD}`)
  return !!given && !!expected && timingSafeEqual(given, expected)
}

export function createSession(now = Date.now()): string | null {
  const expires = String(now + SESSION_SECONDS * 1000)
  const signature = hmac(`sesion:${expires}`)
  return signature && `${expires}.${signature.toString('base64url')}`
}

export function isSessionValid(token: string | undefined, now = Date.now()): boolean {
  const [expires, signature, ...rest] = token?.split('.') ?? []
  if (!expires || !signature || rest.length || !/^\d+$/.test(expires) || Number(expires) <= now) return false
  const expected = hmac(`sesion:${expires}`)
  const given = Buffer.from(signature, 'base64url')
  return !!expected && given.length === expected.length && timingSafeEqual(given, expected)
}
