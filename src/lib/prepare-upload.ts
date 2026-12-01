// Prepara los archivos en el navegador antes de subirlos.

const PEAKS = 600
const PAGE_WIDTH = 1400
const MAX_PAGES = 60

export type PreparedPages = { pages: Blob[]; pageSize: [number, number] }

// Mismo cálculo que el de las canciones incluidas en src/data/waveforms.json
export async function readAudio(file: File): Promise<{ duration: number; peaks: number[] }> {
  const context = new OfflineAudioContext(1, 1, 22050)
  let audio: AudioBuffer
  try {
    audio = await context.decodeAudioData(await file.arrayBuffer())
  } catch {
    throw new Error('No se pudo leer ese audio. Prueba con un MP3, M4A o WAV.')
  }
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i))
  const levels: number[] = []
  for (let i = 0; i < PEAKS; i++) {
    const from = Math.floor((i * audio.length) / PEAKS)
    const to = Math.max(from + 1, Math.floor(((i + 1) * audio.length) / PEAKS))
    let sum = 0
    for (let s = from; s < to; s++) {
      let mono = 0
      for (const channel of channels) mono += channel[s] ?? 0
      sum += (mono / channels.length) ** 2
    }
    levels.push(Math.sqrt(sum / (to - from)))
  }
  const max = levels.reduce((a, b) => Math.max(a, b), 0) || 1
  return {
    duration: Math.round(audio.duration * 100) / 100,
    peaks: levels.map(level => Math.max(2, Math.round(100 * (level / max) ** 1.2))),
  }
}

export async function readScore(file: File): Promise<PreparedPages> {
  if (file.type !== 'application/pdf') {
    try {
      const image = await createImageBitmap(file)
      const pageSize: [number, number] = [image.width, image.height]
      image.close()
      return { pages: [file], pageSize }
    } catch {
      throw new Error('No se pudo leer esa imagen. Prueba con JPG, PNG o PDF.')
    }
  }

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url,
  ).toString()

  const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
  try {
    const pdf = await task.promise.catch(() => {
      throw new Error('No se pudo leer ese PDF. Revisa que no tenga contraseña.')
    })
    if (pdf.numPages > MAX_PAGES) throw new Error(`El PDF tiene más de ${MAX_PAGES} páginas.`)

    const pages: Blob[] = []
    let pageSize: [number, number] = [1, 1]
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n)
      const viewport = page.getViewport({ scale: PAGE_WIDTH / page.getViewport({ scale: 1 }).width })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.88))
      if (!blob) throw new Error('No se pudo convertir el PDF en este navegador.')
      pages.push(blob)
      if (n === 1) pageSize = [canvas.width, canvas.height]
      canvas.width = canvas.height = 0 // libera memoria en celulares
    }
    return { pages, pageSize }
  } finally {
    await task.destroy()
  }
}
