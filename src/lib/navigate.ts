// Anterior y siguiente, igual en el computador y en el celular.
// "Anterior" vuelve al inicio si la canción ya avanzó; si recién empieza, va a la anterior.
export const RESTART_AFTER_S = 3

export function neighbor(ids: string[], current: string | null, step: 1 | -1) {
  if (!ids.length) return null
  const at = current ? ids.indexOf(current) : -1
  if (at < 0) return ids[0]
  return ids[(at + step + ids.length) % ids.length]
}
