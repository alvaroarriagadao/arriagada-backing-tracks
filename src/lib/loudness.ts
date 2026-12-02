// Mide el volumen percibido de una pista en el navegador. Se usa al subir una pista y,
// si una pista no trae su medición, cuando el reproductor está en pausa.
export type Loudness = { lufs: number | null; peakDb: number }

export async function measureLoudness(file: Blob): Promise<Loudness> {
  const data = await file.arrayBuffer()
  // Se decodifica a la frecuencia propia del archivo, sin abrir la salida de audio.
  const probe = new OfflineAudioContext(1, 1, 44100)
  const audio = await probe.decodeAudioData(data)
  const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i).slice())

  const worker = new Worker(new URL('./loudness.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Loudness>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<{ ok: boolean; lufs: number | null; peakDb: number; error?: string }>) => {
        if (e.data.ok) resolve({ lufs: e.data.lufs, peakDb: e.data.peakDb })
        else reject(new Error(e.data.error))
      }
      worker.onerror = e => reject(new Error(e.message))
      worker.postMessage({ channels, sampleRate: audio.sampleRate }, channels.map(c => c.buffer))
    })
  } finally {
    worker.terminate()
  }
}
