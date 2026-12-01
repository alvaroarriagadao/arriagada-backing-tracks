import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'

// Todo es privado salvo estas listas: la página para los músicos, sus archivos, el login,
// los archivos internos de Next (código, estilos y fuentes) y el control del celular, que
// no muestra nada ni puede dar órdenes sin vincularse antes (ver api/control/remote).
const PUBLIC_PATHS = new Set([
  '/canciones', '/entrar', '/api/entrar', '/control', '/api/control/remote',
  '/logo.png', '/favicon.ico', '/_next/image',
])
const PUBLIC_FOLDERS = ['/songs/', '/_next/static/']

// Rutas codificadas o con una carpeta "..": Vercel puede resolverlas hacia otra carpeta,
// como /backingtracks. Dos puntos dentro de un nombre sí valen: Next los usa en sus archivos.
const DISGUISED = /%|\\|\/\/|(^|\/)\.{1,2}(\/|$)/

function isPublic(pathname: string) {
  if (PUBLIC_PATHS.has(pathname)) return true
  return PUBLIC_FOLDERS.some(folder => pathname.startsWith(folder)) && !DISGUISED.test(pathname)
}

// A propósito no hay "matcher": toda solicitud debe pasar por aquí. Al excluir /_next/,
// rutas como /_next/..%2fbackingtracks/... entregaban los audios privados sin sesión.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // Se revisa también la dirección tal como llegó, antes de que se normalice.
  const rawPath = request.url.replace(/^[a-z]+:\/\/[^/]+/i, '').split(/[?#]/)[0]
  if (isPublic(pathname) && !DISGUISED.test(rawPath)) return NextResponse.next()
  if (isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next()
  if (pathname === '/') return NextResponse.redirect(new URL('/entrar', request.url))
  return new NextResponse('No autorizado', { status: 401, headers: { 'Cache-Control': 'no-store' } })
}
