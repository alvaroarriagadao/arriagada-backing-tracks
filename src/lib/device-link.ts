// Conexión entre el computador ("host") y el celular ("remote"), en el navegador.
// 1. Buzón en internet: siempre disponible. Sirve para encontrarse y de respaldo.
// 2. Canal directo (WebRTC) por la red local: instantáneo y, una vez abierto, sigue
//    funcionando aunque se corte internet. No usa servidores de terceros.
// Cada mensaje lleva el estado completo de quien lo envía: perder uno no rompe nada.

export type LinkStatus = 'connecting' | 'direct' | 'internet' | 'lost'
export type SyncResult = { doc: string | null } | { error: 'denied' | 'missing' | 'network' }

type Signal = { id: string; type: 'offer' | 'answer'; sdp: string }
type Envelope<T> = { boot: string; n: number; now: number; payload: T; signal?: Signal }

interface Options<Out, In> {
  side: 'host' | 'remote'
  sync: (doc: string | undefined) => Promise<SyncResult>
  payload: () => Out
  /** fresh es false cuando es un mensaje viejo que estaba en el buzón al abrir la página. */
  onMessage: (message: In, info: { now: number; fresh: boolean }) => void
  onStatus: (status: LinkStatus) => void
  onDenied: (reason: 'denied' | 'missing') => void
}

const PING_MS = 1000
const DIRECT_LOST_MS = 3500   // sin señal directa: se vuelve al buzón
const DIRECT_CLOSE_MS = 10_000
const LOST_MS = 9000          // sin ninguna señal: desconectado
const ATTEMPT_MS = 12_000
const IDLE_MS = 60_000

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('')

// Espera las direcciones de la red local para mandarlas todas en un solo mensaje.
function gathered(pc: RTCPeerConnection) {
  return new Promise<void>(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve()
    const timer = setTimeout(resolve, 2000)
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve() }
    })
  })
}

export class DeviceLink<Out, In> {
  private boot = randomId()
  private n = 0
  private stopped = false
  private dirty = true
  private urgent = false // hay algo que enviar por internet sin esperar el próximo turno
  private primed = false
  private started = Date.now()
  private lastWrite = 0
  private heardAt = 0
  private directHeardAt = 0
  private peer = { boot: '', n: -1 }
  private wake: () => void = () => {}
  private pings?: ReturnType<typeof setInterval>
  private status?: LinkStatus

  private pc?: RTCPeerConnection
  private channel?: RTCDataChannel
  private signal?: Signal
  private attempt?: { id: string; until: number }
  private nextAttempt = 0
  private answered = ''

  constructor(private options: Options<Out, In>) {}

  start() {
    document.addEventListener('visibilitychange', this.onVisible)
    window.addEventListener('online', this.onVisible)
    this.pings = setInterval(this.ping, PING_MS)
    void this.run()
  }

  stop() {
    this.stopped = true
    clearInterval(this.pings)
    document.removeEventListener('visibilitychange', this.onVisible)
    window.removeEventListener('online', this.onVisible)
    this.closeDirect()
    this.wake()
  }

  /** Avisa de inmediato que cambió algo importante. */
  touch() {
    this.sendDirect()
    if (this.isDirect()) this.dirty = true
    else this.touchInternet()
  }

  /** Además del canal directo, usa internet. Para órdenes que no tuvieron respuesta. */
  touchInternet() {
    this.dirty = this.urgent = true
    this.wake()
  }

  // ── Mensajes ──
  private build(signal?: Signal) {
    const envelope: Envelope<Out> = {
      boot: this.boot, n: ++this.n, now: Date.now(), payload: this.options.payload(), signal,
    }
    return JSON.stringify(envelope)
  }

  private receive(raw: string, direct: boolean, fresh: boolean) {
    let message: Envelope<In>
    try { message = JSON.parse(raw) } catch { return }
    if (typeof message?.boot !== 'string' || typeof message.n !== 'number') return
    // Repetido o atrasado: ya llegó uno más nuevo.
    if (message.boot === this.peer.boot && message.n <= this.peer.n) return
    this.peer = { boot: message.boot, n: message.n }
    if (fresh) {
      this.heardAt = Date.now()
      if (direct) this.directHeardAt = this.heardAt
    }
    this.options.onMessage(message.payload, { now: message.now, fresh })
    if (fresh && !direct) void this.negotiate(message.signal).catch(() => this.endAttempt())
    this.updateStatus()
  }

  // ── Buzón en internet ──
  private async run() {
    while (!this.stopped) {
      if (this.options.side === 'remote' && document.visibilityState === 'hidden') {
        await this.pause()
        continue
      }
      const now = Date.now()
      const write = this.dirty || now - this.lastWrite >= this.pace().write
      if (write) this.dirty = false
      this.urgent = false
      const result = await this.options.sync(write ? this.build(this.signal) : undefined)
      if (this.stopped) return

      if ('doc' in result) {
        if (write) this.lastWrite = now
        const fresh = this.primed
        this.primed = true
        if (result.doc) this.receive(result.doc, false, fresh)
      } else {
        if (write) this.dirty = true
        // Sin permiso no se sigue intentando, salvo que el canal directo funcione: aunque
        // el permiso venza en pleno show, el celular no pierde el control.
        if (result.error !== 'network' && !this.isDirect()) {
          this.stop() // también detiene los avisos de estado, que taparían este resultado
          this.options.onDenied(result.error)
          return
        }
      }
      this.updateStatus()
      if ('error' in result) await this.pause(this.isDirect() ? this.pace().read : 1500)
      else if (!this.urgent) await this.pause(this.pace().read)
    }
  }

  // Cuánto esperar entre lecturas y escrituras. Con canal directo casi no se usa internet.
  private pace() {
    if (this.isDirect()) return { read: 15_000, write: 15_000 }
    const quiet = Date.now() - Math.max(this.heardAt, this.started)
    if (this.options.side === 'remote' || quiet < IDLE_MS) return { read: 1000, write: 3000 }
    return { read: quiet < 30 * 60_000 ? 3000 : 10_000, write: 15_000 }
  }

  private pause(ms?: number) {
    return new Promise<void>(resolve => {
      const timer = ms === undefined ? undefined : setTimeout(resolve, ms)
      this.wake = () => { clearTimeout(timer); resolve() }
    })
  }

  private onVisible = () => {
    if (document.visibilityState !== 'visible') return
    this.nextAttempt = 0
    this.touchInternet()
  }

  // ── Canal directo ──
  private isDirect() {
    return this.channel?.readyState === 'open' && Date.now() - this.directHeardAt < DIRECT_LOST_MS
  }

  private sendDirect() {
    if (this.channel?.readyState !== 'open' || this.channel.bufferedAmount > 100_000) return
    try { this.channel.send(this.build()) } catch { /* se cerró: sigue por el buzón */ }
  }

  private ping = () => {
    this.sendDirect()
    const wasDirect = this.status === 'direct'
    if (this.channel && !this.isDirect() && Date.now() - this.directHeardAt > DIRECT_CLOSE_MS) this.closeDirect()
    if (this.attempt && Date.now() > this.attempt.until) this.endAttempt()
    this.updateStatus()
    if (wasDirect && this.status !== 'direct') this.touchInternet()
  }

  private async negotiate(signal?: Signal) {
    if (typeof RTCPeerConnection === 'undefined') return
    if (this.options.side === 'host') {
      if (signal?.type === 'offer' && signal.id !== this.answered) await this.answer(signal)
      return
    }
    if (signal?.type === 'answer' && signal.id === this.attempt?.id && this.pc?.signalingState === 'have-local-offer') {
      await this.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp })
    } else if (!this.attempt && !this.isDirect() && Date.now() >= this.nextAttempt) {
      await this.offer()
    }
  }

  private async offer() {
    this.closeDirect()
    const id = randomId()
    const pc = this.pc = new RTCPeerConnection()
    this.attempt = { id, until: Date.now() + ATTEMPT_MS }
    this.attach(pc, pc.createDataChannel('control'))
    await pc.setLocalDescription(await pc.createOffer())
    await gathered(pc)
    if (pc !== this.pc || !pc.localDescription) return
    this.signal = { id, type: 'offer', sdp: pc.localDescription.sdp }
    this.touchInternet()
  }

  private async answer(offer: Signal) {
    this.answered = offer.id
    this.closeDirect()
    const pc = this.pc = new RTCPeerConnection()
    pc.addEventListener('datachannel', e => this.attach(pc, e.channel))
    await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp })
    await pc.setLocalDescription(await pc.createAnswer())
    await gathered(pc)
    if (pc !== this.pc || !pc.localDescription) return
    this.signal = { id: offer.id, type: 'answer', sdp: pc.localDescription.sdp }
    this.touchInternet()
  }

  private attach(pc: RTCPeerConnection, channel: RTCDataChannel) {
    const open = () => {
      if (pc !== this.pc) return
      this.channel = channel
      this.directHeardAt = Date.now()
      this.attempt = undefined
      this.signal = undefined
      this.sendDirect()
      this.updateStatus()
    }
    channel.addEventListener('message', e => {
      if (pc === this.pc && typeof e.data === 'string') this.receive(e.data, true, true)
    })
    channel.addEventListener('close', () => {
      if (pc !== this.pc) return
      this.closeDirect()
      this.updateStatus()
      this.touchInternet()
    })
    if (channel.readyState === 'open') open()
    else channel.addEventListener('open', open)
  }

  private endAttempt() {
    this.nextAttempt = Date.now() + 30_000 // en esta red no se pudo: se prueba más tarde
    this.closeDirect()
  }

  private closeDirect() {
    const pc = this.pc
    this.pc = this.channel = this.attempt = this.signal = undefined
    pc?.close()
  }

  private updateStatus() {
    const now = Date.now()
    const status: LinkStatus = this.isDirect() ? 'direct'
      : now - this.heardAt < LOST_MS ? 'internet'
      : this.heardAt || now - this.started > LOST_MS ? 'lost' : 'connecting'
    if (status === this.status) return
    this.status = status
    this.options.onStatus(status)
  }
}

/** Llama al servidor sin quedarse esperando si la red está pegada. */
export async function callControl(side: 'host' | 'remote', body: object) {
  return fetch(`/api/control/${side}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  })
}

export async function syncControl(side: 'host' | 'remote', body: object): Promise<SyncResult> {
  try {
    const res = await callControl(side, body)
    if (res.status === 401) return { error: 'denied' }
    if (res.status === 503) return { error: 'missing' }
    return res.ok ? await res.json() as SyncResult : { error: 'network' }
  } catch { return { error: 'network' } }
}
