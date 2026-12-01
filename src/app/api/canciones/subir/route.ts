import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, isSessionValid } from '@/lib/session'
import { FILES_PREFIX } from '@/lib/uploads'

// Da permiso para subir un archivo directo a Vercel Blob: las funciones no aceptan más de 4,5 MB.
export async function POST(request: NextRequest) {
  if (!isSessionValid(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  try {
    const result = await handleUpload({
      request,
      body: (await request.json()) as HandleUploadBody,
      token: process.env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async pathname => {
        if (!pathname.startsWith(FILES_PREFIX) || pathname.includes('..')) throw new Error('Ruta no permitida')
        return {
          allowedContentTypes: ['audio/*', 'application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
          maximumSizeInBytes: 150 * 1024 * 1024,
          addRandomSuffix: true,
        }
      },
    })
    return NextResponse.json(result)
  } catch (error) {
    console.error('Permiso de subida', error)
    return NextResponse.json({ error: 'No se pudo preparar la subida' }, { status: 400 })
  }
}
