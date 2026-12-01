// Buzón temporal entre el computador y el celular. Solo se usa en el servidor.
// En Vercel se guarda en Upstash Redis. En el computador, sin Redis, queda en memoria.
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN

export class MailboxMissing extends Error {}

type Command =
  | ['SET', key: string, value: string, 'EX', seconds: number]
  | ['GET' | 'GETDEL' | 'DEL', key: string]

// Se guarda en globalThis para que todas las rutas compartan la misma memoria.
const shared = globalThis as typeof globalThis & { aaMailbox?: Map<string, { value: string; until: number }> }

function runInMemory([name, key, ...rest]: Command): string | null {
  const memory = (shared.aaMailbox ??= new Map())
  const entry = memory.get(key)
  const value = entry && entry.until > Date.now() ? entry.value : null
  if (name === 'SET') memory.set(key, { value: rest[0] as string, until: Date.now() + (rest[2] as number) * 1000 })
  else if (name !== 'GET') memory.delete(key)
  return value
}

/** Ejecuta las órdenes en el orden dado y devuelve una respuesta por cada una. */
export async function mailbox(commands: Command[]): Promise<(string | null)[]> {
  if (!url || !token) {
    if (process.env.VERCEL) throw new MailboxMissing()
    return commands.map(runInMemory)
  }
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
  })
  if (!res.ok) throw new Error(`Redis respondió ${res.status}`)
  const results = await res.json() as { result?: string | null; error?: string }[]
  return results.map(({ result, error }) => {
    if (error) throw new Error('Redis rechazó una orden')
    return result ?? null
  })
}
