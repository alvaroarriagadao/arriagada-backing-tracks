// Nivela una pista en un hilo aparte: sube su volumen hasta el nivel común, limita los
// picos, la vuelve a medir y la entrega como MP3 de 320 kbps.
import { createMp3Encoder } from 'wasm-media-encoders'
import { limit } from './leveler-core'
import { measure } from './loudness-core'

type Request = { channels: Float32Array[]; sampleRate: number; lufs: number; target: number; maxBoost: number }

const post = (message: object, transfer: Transferable[] = []) => self.postMessage(message, { transfer })

self.onmessage = async (e: MessageEvent<Request>) => {
  try {
    const { channels, sampleRate, target, maxBoost } = e.data
    // El limitador baja un poco la energía: se corrige hasta quedar en el nivel (máx. 3 vueltas).
    let gainDb = Math.min(maxBoost, target - e.data.lufs)
    let result = limit(channels, sampleRate, gainDb)
    let lufs = measure({ channels: result.channels, sampleRate }).lufs ?? target
    for (let round = 0; round < 2 && lufs < target - 0.15 && gainDb < maxBoost; round++) {
      post({ step: 'adjust' })
      gainDb = Math.min(maxBoost, gainDb + (target - lufs))
      result = limit(channels, sampleRate, gainDb)
      lufs = measure({ channels: result.channels, sampleRate }).lufs ?? target
    }

    post({ step: 'encode', progress: 0 })
    const encoder = await createMp3Encoder()
    encoder.configure({ sampleRate, channels: result.channels.length as 1 | 2, bitrate: 320 })
    const parts: Uint8Array[] = []
    const block = 1152 * 64
    const total = result.channels[0].length
    for (let at = 0; at < total; at += block) {
      const piece = encoder.encode(result.channels.map(ch => ch.subarray(at, at + block)))
      parts.push(piece.slice()) // el codificador reutiliza su memoria: hay que copiar
      if (at % (block * 20) === 0) post({ step: 'encode', progress: Math.round((at / total) * 100) })
    }
    parts.push(encoder.finalize().slice())
    const mp3 = new Blob(parts as BlobPart[], { type: 'audio/mpeg' })
    post({ ok: true, mp3, gainDb: Math.round(gainDb * 10) / 10, touched: result.touched })
  } catch (error) {
    post({ ok: false, error: String(error) })
  }
}

export {}
