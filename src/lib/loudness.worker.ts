// Mide el volumen en un hilo aparte: no traba la página ni la música.
import { measure, type MeasureRequest } from './loudness-core'

self.onmessage = (e: MessageEvent<MeasureRequest>) => {
  try { self.postMessage({ ok: true, ...measure(e.data) }) }
  catch (error) { self.postMessage({ ok: false, error: String(error) }) }
}
