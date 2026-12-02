// Sube el volumen de una pista con un limitador suave, sin procesar nada mientras suena.
// Se aplica UNA ganancia a toda la canción (conserva sus partes fuertes y suaves); el
// limitador solo frena los picos aislados que se pasarían del techo.

const LOOKAHEAD_S = 0.002 // el limitador se anticipa 2 ms: el pico nunca alcanza a pasar
const RELEASE_S = 0.06    // y suelta en 60 ms, como el que se usó con The Rain
export const CEILING = 0.79 // -2 dBFS: después del MP3 el pico real queda bajo 0 dBTP

/** Devuelve una copia con la ganancia aplicada y los picos limitados al techo. */
export function limit(channels: Float32Array[], sampleRate: number, gainDb: number) {
  const gain = 10 ** (gainDb / 20)
  const n = channels[0].length
  const need = new Float32Array(n) // cuánto hay que bajar cada muestra para no pasar el techo
  for (let i = 0; i < n; i++) {
    let peak = 0
    for (const ch of channels) { const v = Math.abs(ch[i]) * gain; if (v > peak) peak = v }
    need[i] = peak > CEILING ? CEILING / peak : 1
  }

  // Mínimo de las próximas muestras (anticipación), con una cola de valores crecientes.
  const look = Math.max(1, Math.round(LOOKAHEAD_S * sampleRate))
  const ahead = new Float32Array(n)
  const queue = new Int32Array(n)
  let head = 0, tail = 0
  for (let i = n - 1; i >= 0; i--) {
    while (tail > head && need[queue[tail - 1]] >= need[i]) tail--
    queue[tail++] = i
    while (queue[head] > i + look) head++
    ahead[i] = need[queue[head]]
  }

  // Promedio de esa ventana: la bajada es gradual y nunca queda sobre lo necesario.
  const env = new Float32Array(n)
  const release = 1 - Math.exp(-1 / (RELEASE_S * sampleRate))
  let sum = 0, previous = 1
  for (let i = 0; i < n; i++) {
    sum += ahead[i]
    if (i > look) sum -= ahead[i - look - 1]
    const smooth = sum / Math.min(i + 1, look + 1)
    previous = Math.min(smooth, previous + (1 - previous) * release)
    env[i] = previous
  }

  let touched = 0
  for (let i = 0; i < n; i++) if (env[i] < 0.999) touched++
  const out = channels.map(ch => {
    const y = new Float32Array(n)
    for (let i = 0; i < n; i++) y[i] = Math.max(-1, Math.min(1, ch[i] * gain * env[i]))
    return y
  })
  return { channels: out, touched: touched / n }
}
