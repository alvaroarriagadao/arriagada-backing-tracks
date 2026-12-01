import type { NextRequest } from 'next/server'

// Límite de intentos por conexión. Vive en la memoria de cada servidor de Vercel:
// frena a quien prueba claves, pero no reemplaza una clave difícil de adivinar.
export function createLimiter(maxFails: number, windowMs: number) {
  const fails = new Map<string, { count: number; until: number }>()

  return (request: NextRequest) => {
    const now = Date.now()
    for (const [key, entry] of fails) if (entry.until <= now) fails.delete(key)

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'desconocida'
    const entry = fails.get(ip) ?? { count: 0, until: now + windowMs }
    if (entry.count >= maxFails) return { blocked: true as const }
    // Se cuenta antes de revisar, para que los intentos simultáneos no se salten el límite.
    entry.count++
    fails.set(ip, entry)
    return { blocked: false as const, clear: () => { fails.delete(ip) } }
  }
}
