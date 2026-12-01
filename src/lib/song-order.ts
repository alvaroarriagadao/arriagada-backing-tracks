// Orden de las canciones: cada músico guarda el suyo en su propio navegador.
const KEY = 'aa-canciones-orden'
const listeners = new Set<() => void>()
let memory: string | null = null // respaldo si el navegador bloquea localStorage

export function subscribeOrder(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function readOrder(): string {
  if (memory !== null) return memory
  try { return localStorage.getItem(KEY) ?? '' } catch { return '' }
}

export function writeOrder(ids: string[]) {
  const value = ids.join(',')
  memory = value
  try {
    if (value) localStorage.setItem(KEY, value)
    else localStorage.removeItem(KEY)
  } catch { /* queda en memoria */ }
  listeners.forEach(cb => cb())
}

export function applyOrder<T extends { id: string }>(items: T[], saved: string): T[] {
  const byId = new Map(items.map(item => [item.id, item]))
  const ordered: T[] = []
  for (const id of saved.split(',')) {
    const item = byId.get(id)
    if (item) { ordered.push(item); byId.delete(id) }
  }
  return [...ordered, ...byId.values()]
}
