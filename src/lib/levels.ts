// Igualar el volumen entre pistas de artistas distintos.
// Cada pista trae su volumen percibido (LUFS). Las más fuertes se bajan hasta TARGET_LUFS.
// Solo se baja: nunca se sube, así no hay riesgo de saturar ni hace falta procesar el
// audio mientras suena. Las que estaban bajo este nivel se subieron una vez en su archivo.
export const TARGET_LUFS = -16

export function trackGain(lufs: number | undefined) {
  if (lufs === undefined || !Number.isFinite(lufs)) return 1
  return Math.min(1, 10 ** ((TARGET_LUFS - lufs) / 20))
}

/** La perilla va de 0 a 100. El oído percibe mejor una curva que una línea recta. */
export function knobGain(volume: number) {
  return (Math.min(100, Math.max(0, volume)) / 100) ** 2
}

export const VOLUME_STEP = 5
