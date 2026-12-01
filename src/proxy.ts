import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'

// Todo es privado salvo esta lista: la página para los músicos, sus archivos y el login.
const PUBLIC_PATHS = new Set(['/canciones', '/entrar', '/api/entrar', '/logo.png', '/favicon.ico'])

function isPublic(pathname: string) {
  if (PUBLIC_PATHS.has(pathname)) return true
  // Sin rutas codificadas ni "..", para que nadie llegue a otra carpeta a través de /songs/.
  return pathname.startsWith('/songs/') && !/%|\.\.|\\/.test(pathname)
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (isPublic(pathname) || isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next()
  }
  if (pathname === '/') return NextResponse.redirect(new URL('/entrar', request.url))
  return new NextResponse('No autorizado', { status: 401, headers: { 'Cache-Control': 'no-store' } })
}

export const config = {
  matcher: '/((?!_next/).*)',
}
