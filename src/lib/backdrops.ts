// Fondos animados. Todos tienen el logo en el mismo lugar, así uno se funde con otro.
// Son opcionales: se descargan solo cuando no queda ninguna pista por bajar.
export const FIRST_BACKDROP = 'fondo-rayos'
export const BACKDROPS = ['rayos', 'azul', 'mora', 'negro', 'rojo', 'verde'].map(color => ({
  id: `fondo-${color}`,
  file: (size: 720 | 1080) => `/songs/video/${color === 'rayos' ? 'rayos' : `fondo-${color}`}-${size}.mp4`,
}))

/**
 * Elige un fondo al azar para una canción. Se repite el mismo si la canción vuelve a sonar,
 * nunca es igual al que se ve ahora y no se repite ninguno hasta usarlos todos.
 */
export function pickBackdrop(
  songId: string,
  ready: string[],
  current: string | null,
  memory: { bySong: Map<string, string>; used: string[] },
) {
  const kept = memory.bySong.get(songId)
  if (kept && kept !== current && ready.includes(kept)) return kept
  const others = ready.filter(id => id !== current)
  if (!others.length) return null
  let pool = others.filter(id => !memory.used.includes(id))
  if (!pool.length) { memory.used.length = 0; pool = others }
  const chosen = pool[Math.floor(Math.random() * pool.length)]
  memory.used.push(chosen)
  memory.bySong.set(songId, chosen)
  return chosen
}
