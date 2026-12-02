// Volumen percibido según ITU-R BS.1770-4 / EBU R128 (el mismo cálculo que ffmpeg ebur128).
// Corre en un hilo aparte: no traba la página ni la música.

type MeasureRequest = { channels: Float32Array[]; sampleRate: number }

function biquad(x: Float32Array, b: number[], a: number[]) {
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i]
    const out = b[0] * v + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2
    x2 = x1; x1 = v; y2 = y1; y1 = out
    y[i] = out
  }
  return y
}

// Filtro de ponderación K, calculado para la frecuencia de muestreo del archivo.
function kWeight(x: Float32Array, fs: number) {
  const shelf = (() => {
    const G = 3.999843853973347, f0 = 1681.974450955533, Q = 0.7071752369554196
    const K = Math.tan(Math.PI * f0 / fs), Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416
    const a0 = 1 + K / Q + K * K
    return {
      b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0],
      a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0],
    }
  })()
  const highpass = (() => {
    const f0 = 38.13547087602444, Q = 0.5003270373238773
    const K = Math.tan(Math.PI * f0 / fs)
    const a0 = 1 + K / Q + K * K
    return { b: [1, -2, 1], a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] }
  })()
  return biquad(biquad(x, shelf.b, shelf.a), highpass.b, highpass.a)
}

function measure({ channels, sampleRate }: MeasureRequest) {
  let peak = 0
  for (const ch of channels) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > peak) peak = v }

  const weighted = channels.slice(0, 2).map(ch => kWeight(ch, sampleRate))
  const block = Math.round(0.4 * sampleRate), step = Math.round(0.1 * sampleRate)
  const powers: number[] = []
  for (let start = 0; start + block <= weighted[0].length; start += step) {
    let sum = 0
    for (const ch of weighted) {
      let s = 0
      for (let i = start; i < start + block; i++) s += ch[i] * ch[i]
      sum += s / block
    }
    powers.push(sum)
  }
  const loud = (p: number) => -0.691 + 10 * Math.log10(p)
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const absolute = powers.filter(p => loud(p) > -70)
  if (!absolute.length) return { lufs: null, peakDb: 20 * Math.log10(peak || 1e-9) }
  const relative = loud(mean(absolute)) - 10
  const gated = absolute.filter(p => loud(p) > relative)
  return { lufs: Math.round(loud(mean(gated)) * 10) / 10, peakDb: Math.round(200 * Math.log10(peak || 1e-9)) / 10 }
}

self.onmessage = (e: MessageEvent<MeasureRequest>) => {
  try { self.postMessage({ ok: true, ...measure(e.data) }) }
  catch (error) { self.postMessage({ ok: false, error: String(error) }) }
}

export {} // archivo propio del hilo aparte
