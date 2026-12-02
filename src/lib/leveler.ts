// Sube el volumen de una pista que suena más baja que el resto. Corre en el navegador al
// subirla (o con "Igualar volumen"); la música nunca se procesa mientras suena.
import { TARGET_LUFS } from './levels'
import { measureLoudness } from './loudness'

export const MAX_BOOST_DB = 6 // más que esto aplastaría demasiado los golpes
const SAMPLE_RATE = 44100

export type LevelStep = 'decode' | 'level' | 'encode' | 'check'
export type Leveled = { file: Blob; lufs: number; peakDb: number; gainDb: number; capped: boolean }

export const needsBoost = (lufs: number | null | undefined) =>
  typeof lufs === 'number' && lufs < TARGET_LUFS - 1

export async function levelTrack(source: Blob, lufs: number, onStep: (step: LevelStep, progress?: number) => void): Promise<Leveled> {
  onStep('decode')
  const audio = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await source.arrayBuffer())
  const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i).slice())

  onStep('level')
  const worker = new Worker(new URL('./leveler.worker.ts', import.meta.url), { type: 'module' })
  const result = await new Promise<{ mp3: Blob; gainDb: number }>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<{ ok?: boolean; mp3?: Blob; gainDb?: number; error?: string; step?: string; progress?: number }>) => {
      const m = e.data
      if (m.step === 'encode') onStep('encode', m.progress)
      else if (m.ok) resolve({ mp3: m.mp3!, gainDb: m.gainDb! })
      else if (m.ok === false) reject(new Error(m.error))
    }
    worker.onerror = e => reject(new Error(e.message))
    worker.postMessage(
      { channels, sampleRate: SAMPLE_RATE, lufs, target: TARGET_LUFS, maxBoost: MAX_BOOST_DB },
      channels.map(c => c.buffer),
    )
  }).finally(() => worker.terminate())

  // Se vuelve a medir el MP3 final: lo que se sube es lo que se comprobó.
  onStep('check')
  const final = await measureLoudness(result.mp3)
  if (final.lufs === null) throw new Error('No se pudo comprobar la pista nivelada')
  return {
    file: result.mp3, lufs: final.lufs, peakDb: final.peakDb, gainDb: result.gainDb,
    capped: result.gainDb >= MAX_BOOST_DB - 0.05 && final.lufs < TARGET_LUFS - 0.5,
  }
}

export const stepText = (step: LevelStep, progress?: number) =>
  step === 'decode' ? 'Preparando la pista'
  : step === 'level' ? 'Igualando el volumen'
  : step === 'encode' ? `Creando el MP3 ${progress ?? 0} %`
  : 'Comprobando el resultado'
