import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { mailbox, MailboxMissing } from '@/lib/mailbox'
import { hmac } from '@/lib/session'

// Vínculo entre el computador (con sesión) y un celular (sin sesión). Solo en el servidor.
// El celular recibe un permiso firmado que sirve únicamente para su vínculo: no abre
// los audios, el reproductor ni las subidas.
export const CONTROL_COOKIE = 'aa_control'
export const CONTROL_SECONDS = 60 * 60 * 12
export const CODE_SECONDS = 60 * 10

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sin I, O, 0 ni 1: se confunden
const CODE = /^[A-HJ-NP-Z2-9]{6}$/
const LINK = /^[\w-]{22}$/
const MAX_DOC = 60_000

export type Side = 'host' | 'remote'
const boxKey = (link: string, side: Side) => `aa:buzon:${link}:${side}`
const codeKey = (code: string) => `aa:codigo:${createHash('sha256').update(code).digest('hex')}`

export const isLink = (value: unknown): value is string => typeof value === 'string' && LINK.test(value)

export async function createCode() {
  const link = randomBytes(16).toString('base64url')
  const code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  await mailbox([['SET', codeKey(code), link, 'EX', CODE_SECONDS]])
  return { link, code }
}

/** Canjea un código. Solo funciona una vez: al leerlo, se borra. */
export async function redeemCode(input: unknown) {
  const code = typeof input === 'string' ? input.trim().toUpperCase() : ''
  if (!CODE.test(code)) return null
  const [link] = await mailbox([['GETDEL', codeKey(code)]])
  return isLink(link) ? link : null
}

export function createPass(link: string, now = Date.now()) {
  const body = `${link}.${now + CONTROL_SECONDS * 1000}`
  const signature = hmac(`control:${body}`)
  return signature && `${body}.${signature.toString('base64url')}`
}

/** Devuelve el vínculo del permiso, o null si está vencido o alterado. */
export function readPass(pass: string | undefined, now = Date.now()) {
  const [link, expires, signature, ...rest] = pass?.split('.') ?? []
  if (!isLink(link) || !expires || !signature || rest.length) return null
  if (!/^\d+$/.test(expires) || Number(expires) <= now) return null
  const expected = hmac(`control:${link}.${expires}`)
  const given = Buffer.from(signature, 'base64url')
  return expected && given.length === expected.length && timingSafeEqual(given, expected) ? link : null
}

/** Cada lado escribe solo en su buzón y lee el del otro. */
export async function exchange(link: string, side: Side, doc: unknown) {
  const other = boxKey(link, side === 'host' ? 'remote' : 'host')
  if (doc === undefined) return (await mailbox([['GET', other]]))[0]
  if (typeof doc !== 'string' || doc.length > MAX_DOC) throw new TypeError('Mensaje no válido')
  return (await mailbox([['SET', boxKey(link, side), doc, 'EX', CONTROL_SECONDS], ['GET', other]]))[1]
}

export async function closeLink(link: string) {
  await mailbox([['DEL', boxKey(link, 'host')], ['DEL', boxKey(link, 'remote')]])
}

export function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function replyError(error: unknown) {
  if (error instanceof TypeError && error.message === 'Mensaje no válido') return reply({ error: 'invalid' }, 400)
  if (error instanceof MailboxMissing) return reply({ error: 'missing' }, 503)
  console.error('control:', error instanceof Error ? error.message : error)
  return reply({ error: 'unavailable' }, 502)
}
