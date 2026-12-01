import type { LoadState } from '@/lib/track-loader'
import { groupPercent, percent } from '@/lib/track-loader'
import type { Track } from '@/types/track'
import css from './player.module.css'

interface Props {
  tracks: Track[] // las que hay que esperar: la primera mitad del set list
  items: Readonly<Record<string, LoadState>>
  sessionExpired: boolean
  onEnter: () => void
}

/** Línea de carga al pie de la pantalla: deja ver la animación completa. */
export default function LoadingPanel({ tracks, items, sessionExpired, onEnter }: Props) {
  const states = tracks.map(t => items[t.id])
  const ready = states.filter(s => s?.status === 'ready').length
  const total = groupPercent(states)
  const now = tracks.find(t => items[t.id]?.status === 'loading')
  const failed = tracks.find(t => items[t.id]?.status === 'failed')

  const text = sessionExpired ? 'Tu sesión venció'
    : failed ? `No se pudo cargar ${failed.name}`
    : now ? `Cargando ${now.name}, ${percent(items[now.id])} %`
    : states.some(s => s?.retrying) ? 'Sin internet, se reintenta solo'
    : 'Revisando las pistas'

  return (
    <section className={css.loading} aria-label="Carga de pistas">
      <p>{text}</p>
      <p>{ready} de {tracks.length} listas</p>
      {sessionExpired
        ? <a href="/entrar">Entrar de nuevo</a>
        : <button type="button" onClick={onEnter}>Entrar ahora</button>}
      <div className={css.loadingBar} role="progressbar" aria-label="Carga de las primeras pistas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={total}>
        <span style={{ transform: `scaleX(${total / 100})` }} />
      </div>
    </section>
  )
}
