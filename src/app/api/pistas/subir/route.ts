import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import type { NextRequest } from 'next/server'
import { FILES_PREFIX, MAX_BYTES, token } from '@/lib/private-tracks'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'

// Da permiso para subir una pista directo a la tienda privada: las funciones no aceptan más de 4,5 MB.
export async function POST(request: NextRequest) {
  if (!isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (!token()) return Response.json({ error: 'missing' }, { status: 503 })
  try {
    const result = await handleUpload({
      request,
      body: (await request.json()) as HandleUploadBody,
      token: token(),
      onBeforeGenerateToken: async pathname => {
        if (!pathname.startsWith(FILES_PREFIX) || pathname.includes('..')) throw new Error('Ruta no permitida')
        return {
          allowedContentTypes: ['audio/*'],
          maximumSizeInBytes: MAX_BYTES,
          addRandomSuffix: true,
        }
      },
    })
    return Response.json(result)
  } catch (error) {
    console.error('Permiso de subida', error instanceof Error ? error.message : error)
    return Response.json({ error: 'No se pudo preparar la subida' }, { status: 400 })
  }
}
