// Descarga completa de las pistas, en orden, para tocar sin depender de internet.
// Cada archivo se baja entero, se verifica y se guarda en este equipo (IndexedDB).
// Una pista está "ready" solo cuando todos sus datos están aquí: se reproduce desde
// una dirección blob: y nunca desde la red.

// optional "first": va antes que las pistas, pero se corre al final si falla o se demora.
// optional "last": solo usa internet cuando no queda ninguna pista por bajar (fondos).
export type LoadItem = { id: string; url: string; mime: string; optional?: 'first' | 'last' }

export type LoadState = {
  status: 'checking' | 'waiting' | 'loading' | 'ready' | 'failed'
  received: number
  total: number | null
  retrying: boolean
  src?: string // blob: local, solo cuando está lista
}

export type LoaderSnapshot = {
  items: Readonly<Record<string, LoadState>>
  sessionExpired: boolean
}

type Entry = LoadItem & {
  status: LoadState['status']
  parts: Blob[]
  received: number
  total: number | null
  etag: string | null
  fails: number
  retryAt: number
  discarded: boolean
  demoted: boolean // un opcional que cede su turno a las pistas
  src?: string
}

type Saved = { url: string; etag: string | null; size: number; blob: Blob }

const STALL_MS = 20_000      // sin recibir datos: se corta y se retoma
const CHECK_MS = 4_000       // espera máxima para saber si hay una versión nueva
const CHUNK_BYTES = 4 << 20  // cada 4 MB los datos salen de la memoria de JavaScript
const PATIENCE = 3           // fallos seguidos antes de probar con otra pista

const QUEUE_CHANGED = 'queue-changed'
const YIELD = 'yield'           // un opcional deja pasar a las pistas
const FIRST_MS = 8000          // tiempo que puede ocupar la animación inicial antes que las pistas

const entries = new Map<string, Entry>()
const listeners = new Set<() => void>()
let order: string[] = []
let priority: string | null = null
let sessionExpired = false
let running = false
let current: { id: string; controller: AbortController } | null = null
let wake: () => void = () => {}
let notifyTimer: ReturnType<typeof setTimeout> | null = null

const EMPTY: LoaderSnapshot = { items: {}, sessionExpired: false }
let snapshot = EMPTY

// ── Estado para React ────────────────────────────────────────────────────────
export function subscribeLoader(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
export const readLoader = () => snapshot
export const readLoaderServer = () => EMPTY

function publish() {
  if (notifyTimer) { clearTimeout(notifyTimer); notifyTimer = null }
  const items: Record<string, LoadState> = {}
  for (const e of entries.values()) {
    items[e.id] = { status: e.status, received: e.received, total: e.total, retrying: e.fails > 0, src: e.src }
  }
  snapshot = { items, sessionExpired }
  listeners.forEach(cb => cb())
}

function publishSoon() {
  notifyTimer ??= setTimeout(publish, 200)
}

// ── Archivos guardados en este equipo ────────────────────────────────────────
let database: Promise<IDBDatabase> | null = null

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('aa-pistas', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('archivos', { keyPath: 'url' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

async function store<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('archivos', mode)
    const request = action(tx.objectStore('archivos'))
    tx.oncomplete = () => resolve(request.result)
    tx.onerror = tx.onabort = () => reject(tx.error ?? request.error)
  })
}

// Lee el principio y el final: confirma que el archivo guardado de verdad se puede abrir.
async function isReadable(blob: Blob, size: number) {
  if (!size || blob.size !== size) return false
  try {
    const [start, end] = await Promise.all([blob.slice(0, 1024).arrayBuffer(), blob.slice(-1024).arrayBuffer()])
    return start.byteLength > 0 && end.byteLength > 0
  } catch { return false }
}

async function readSaved(url: string): Promise<Saved | null> {
  try {
    const saved = await store<Saved | undefined>('readonly', s => s.get(url))
    return saved && await isReadable(saved.blob, saved.size) ? saved : null
  } catch { return null }
}

// Devuelve la copia guardada en disco, que no ocupa memoria. Si el navegador no deja
// guardar (poco espacio o modo privado), se usa la copia en memoria hasta cerrar la página.
async function saveFile(entry: Entry, blob: Blob): Promise<Blob> {
  try {
    await store('readwrite', s => s.put({ url: entry.url, etag: entry.etag, size: blob.size, blob } satisfies Saved))
    return (await readSaved(entry.url))?.blob ?? blob
  } catch { return blob }
}

async function removeOldFiles(folder: string, keep: Set<string>) {
  try {
    const urls = await store('readonly', s => s.getAllKeys())
    for (const url of urls) {
      if (typeof url === 'string' && url.startsWith(folder) && !keep.has(url)) {
        await store('readwrite', s => s.delete(url))
      }
    }
  } catch { /* sin almacenamiento no hay nada que limpiar */ }
}

// ── Revisión inicial ─────────────────────────────────────────────────────────
async function readRemote(url: string) {
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(CHECK_MS) })
    if (!res.ok) return null
    const size = res.headers.has('content-encoding') ? 0 : Number(res.headers.get('content-length'))
    return { etag: res.headers.get('etag'), size: size || null }
  } catch { return null }
}

// Si hay copia guardada se usa, salvo que el servidor confirme que el archivo cambió.
async function check(entry: Entry) {
  const [saved, remote] = await Promise.all([readSaved(entry.url), readRemote(entry.url)])
  entry.total = remote?.size ?? null
  const changed = saved && remote && (
    (saved.etag && remote.etag && saved.etag !== remote.etag) ||
    (remote.size !== null && remote.size !== saved.size)
  )
  if (saved && !changed) setReady(entry, saved.blob)
  else entry.status = 'waiting'
  publish()
  wake()
}

function setReady(entry: Entry, blob: Blob) {
  entry.src = URL.createObjectURL(blob)
  entry.received = entry.total = blob.size
  entry.parts = []
  entry.fails = 0
  entry.status = 'ready'
  if (priority === entry.id) priority = null
}

// ── Descarga ─────────────────────────────────────────────────────────────────
function reset(entry: Entry) {
  entry.parts = []
  entry.received = 0
}

async function download(entry: Entry) {
  const controller = new AbortController()
  current = { id: entry.id, controller }
  entry.status = 'loading'
  publish()

  let timer: ReturnType<typeof setTimeout> | undefined
  const alive = () => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort('stalled'), STALL_MS)
  }

  // Un opcional nunca retrasa las pistas: si hay alguna esperando, deja su turno.
  const started = Date.now()
  const yielding = entry.optional ? setInterval(() => {
    const late = entry.demoted || Date.now() - started > FIRST_MS
    if (late && tracksWaiting()) controller.abort(YIELD)
  }, 500) : undefined

  try {
    alive()
    // Las pistas privadas llegan por partes: se piden seguidas hasta completar el archivo.
    while (!entry.total || entry.received !== entry.total) {
      const before = entry.received
      const more = await receive(entry, controller.signal, alive)
      if (!more) break
      if (entry.received === before) throw new Error('La parte llegó vacía')
    }
    clearTimeout(timer)
    if (!entry.received || (entry.total && entry.received !== entry.total)) throw new Error('Descarga incompleta')

    const blob = new Blob(entry.parts, { type: entry.mime })
    setReady(entry, await saveFile(entry, blob))
  } catch {
    // receive() ya pudo dejarla como "failed" (no existe) o marcar la sesión vencida.
    if (entry.status === 'loading') {
      entry.status = 'waiting'
      if (controller.signal.reason === YIELD) entry.demoted = true
      else if (controller.signal.reason !== QUEUE_CHANGED && !sessionExpired) {
        if (entry.optional) entry.demoted = true
        entry.fails++
        entry.retryAt = Date.now() + Math.min(15_000, 1000 * 2 ** (entry.fails - 1))
      }
    }
  } finally {
    clearTimeout(timer)
    clearInterval(yielding)
    current = null
    publish()
  }
}

/** Devuelve true si el servidor entregó solo una parte y faltan más. */
async function receive(entry: Entry, signal: AbortSignal, alive: () => void): Promise<boolean> {
  // Pedir siempre un rango evita que llegue comprimido y permite retomar donde quedó.
  const headers: Record<string, string> = { Range: `bytes=${entry.received}-` }
  if (entry.received && entry.etag && !entry.etag.startsWith('W/')) headers['If-Range'] = entry.etag
  const res = await fetch(entry.url, { headers, signal, cache: 'no-store' })

  if ((res.status === 401 || res.status === 403) && !entry.optional) {
    sessionExpired = true
    throw new Error('Sesión vencida')
  }
  if (res.status === 416) { reset(entry); throw new Error('Rango no válido') }
  if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
    entry.status = 'failed'
    throw new Error('No disponible')
  }
  // Una página de texto (por ejemplo, el aviso de una red wifi) no es una pista.
  if (!res.ok || !res.body || res.headers.get('content-type')?.startsWith('text/')) throw new Error('Respuesta no válida')

  const etag = res.headers.get('etag')
  const range = /bytes (\d+)-(\d+)\/(\d+)/.exec(res.headers.get('content-range') ?? '')
  if (res.status === 206) {
    const start = range ? Number(range[1]) : entry.received
    if (start !== entry.received || (start > 0 && etag !== entry.etag)) {
      reset(entry)
      throw new Error('El archivo cambió')
    }
    entry.total = range ? Number(range[3]) : null
  } else {
    reset(entry) // mandó el archivo completo desde el inicio
    const size = res.headers.has('content-encoding') ? 0 : Number(res.headers.get('content-length'))
    entry.total = size || null
  }
  entry.etag = etag

  const reader = res.body.getReader()
  let pending: Uint8Array<ArrayBuffer>[] = []
  let pendingBytes = 0
  const flush = () => {
    if (pendingBytes) entry.parts.push(new Blob(pending))
    pending = []
    pendingBytes = 0
  }
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      alive()
      pending.push(value)
      pendingBytes += value.byteLength
      entry.received += value.byteLength
      entry.fails = 0
      if (pendingBytes >= CHUNK_BYTES) flush()
      publishSoon()
    }
  } finally {
    flush() // si se corta, lo recibido queda para retomar
  }
  return res.status === 206 && !!range && Number(range[2]) + 1 < Number(range[3])
}

// ── Cola ─────────────────────────────────────────────────────────────────────
function pickNext(): Entry | null {
  const queue = order.map(id => entries.get(id)).filter(e => e !== undefined)
  // Se espera la revisión inicial para no alterar el orden del set list.
  // Los opcionales no hacen esperar.
  if (sessionExpired || queue.some(e => e.status === 'checking' && !e.optional)) return null
  const turn = (e: Entry) => {
    const delayed = Math.max(0, e.fails - PATIENCE + 1)
    if (e.optional && e.demoted) return 1000 + delayed
    if (e.optional) return -0.5
    return delayed === 0 && e.id === priority ? -1 : delayed
  }
  return queue.filter(e => e.status === 'waiting').sort((a, b) => turn(a) - turn(b))[0] ?? null
}

function tracksWaiting() {
  return order.some(id => {
    const e = entries.get(id)
    return e && !e.optional && (e.status === 'waiting' || e.status === 'checking')
  })
}

function pause(ms?: number) {
  return new Promise<void>(resolve => {
    const timer = ms === undefined ? undefined : setTimeout(resolve, ms)
    wake = () => { clearTimeout(timer); resolve() }
  })
}

async function run() {
  for (;;) {
    const next = pickNext()
    const wait = next ? next.retryAt - Date.now() : undefined
    if (!next) await pause()
    else if (wait! > 0) await pause(wait)
    else await download(next)
  }
}

function retryNow() {
  for (const e of entries.values()) e.retryAt = 0
  wake()
}

// ── Uso desde la página ──────────────────────────────────────────────────────
/** Define qué descargar y en qué orden. Se puede llamar cada vez que cambia el set list. */
export function loadInOrder(items: LoadItem[]) {
  order = items.map(item => item.id)
  if (current && !order.includes(current.id)) current.controller.abort(QUEUE_CHANGED)

  for (const item of items) {
    if (entries.has(item.id)) continue
    const entry: Entry = {
      ...item, status: 'checking', parts: [], received: 0, total: null,
      etag: null, fails: 0, retryAt: 0, discarded: false, demoted: item.optional === 'last',
    }
    entries.set(item.id, entry)
    void check(entry)
  }

  if (!running) {
    running = true
    window.addEventListener('online', retryNow)
    // Pide al navegador que no borre las pistas para liberar espacio.
    navigator.storage?.persist?.().catch(() => {})
    void run()
  }
  publish()
  wake()
}

/** Borra copias de pistas que ya no existen en el catálogo. */
export function forgetMissing(folder: string, urls: string[]) {
  return removeOldFiles(folder, new Set(urls))
}

/** Pone una pista primera en la cola. También reintenta una que falló. */
export function loadFirst(id: string) {
  const entry = entries.get(id)
  if (!entry || entry.status === 'ready') return
  priority = id
  entry.retryAt = 0
  entry.fails = 0
  if (entry.status === 'failed') entry.status = 'waiting'
  if (current && current.id !== id) current.controller.abort(QUEUE_CHANGED)
  publish()
  wake()
}

/** El navegador no pudo reproducir la copia local: se baja de nuevo, una sola vez. */
export function discard(id: string) {
  const entry = entries.get(id)
  if (!entry || entry.status !== 'ready') return
  if (entry.src) URL.revokeObjectURL(entry.src)
  entry.src = undefined
  reset(entry)
  entry.status = entry.discarded ? 'failed' : 'waiting'
  entry.discarded = true
  void store('readwrite', s => s.delete(entry.url)).catch(() => {}).finally(() => { publish(); wake() })
  publish()
}

// ── Textos y porcentajes ─────────────────────────────────────────────────────
export function percent(state: LoadState | undefined) {
  if (!state) return 0
  if (state.status === 'ready') return 100
  return state.total ? Math.min(99, Math.floor((state.received / state.total) * 100)) : 0
}

/** Avance del grupo según el peso de cada archivo; si falta algún peso, según la cantidad. */
export function groupPercent(states: (LoadState | undefined)[]) {
  if (!states.length) return 100
  if (states.every(s => s?.status === 'ready')) return 100
  const total = states.reduce((sum, s) => sum + (s?.total ?? NaN), 0)
  const done = total
    ? states.reduce((sum, s) => sum + (s?.received ?? 0), 0) / total
    : states.reduce((sum, s) => sum + percent(s) / 100, 0) / states.length
  return Math.min(99, Math.floor(done * 100))
}
