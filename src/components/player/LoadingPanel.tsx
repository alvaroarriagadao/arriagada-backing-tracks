import type { LoadState } from '@/lib/track-loader'
import { groupPercent, percent } from '@/lib/track-loader'
import type { Track } from '@/types/track'
import css from './player.module.css'

interface Props {
  tracks: Track[]       // las que hay que esperar: la primera mitad del set list
  totalTracks: number
  items: Readonly<Record<string, LoadState>>
  sessionExpired: boolean
  onEnter: () => void
}

export default function LoadingPanel({ tracks, totalTracks, items, sessionExpired, onEnter }: Props) {
  const states = tracks.map(t => items[t.id])
  const ready = states.filter(s => s?.status === 'ready').length
  const total = groupPercent(states)
  const now = tracks.find(t => items[t.id]?.status === 'loading')
  const retrying = states.some(s => s?.retrying)
  const failed = tracks.find(t => items[t.id]?.status === 'failed')

  const detail = sessionExpired ? 'Tu sesión venció. Entra de nuevo para seguir cargando.'
    : failed ? `No se pudo cargar ${failed.name}. Puedes entrar y reintentarla desde la lista.`
    : now ? `Cargando ${now.name}, ${percent(items[now.id])} %`
    : retrying ? 'Se cortó internet. La carga sigue sola cuando vuelva.'
    : 'Revisando las pistas guardadas en este equipo'

  return (
    <section className={css.loading} aria-label="Carga de pistas">
      <div className={css.loadingHead}>
        <h1>Cargando tus pistas</h1>
        <strong>{total} %</strong>
      </div>
      <div className={css.loadingBar} role="progressbar" aria-label="Carga de las primeras pistas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={total}>
        <span style={{ transform: `scaleX(${total / 100})` }} />
      </div>
      <p className={css.loadingNow}>{ready} de {tracks.length} listas. {detail}</p>
      <div className={css.loadingFoot}>
        {totalTracks > tracks.length && (
          <p>El reproductor se abre con las primeras {tracks.length}. Las otras {totalTracks - tracks.length} siguen cargando mientras tocas.</p>
        )}
        {sessionExpired
          ? <a href="/entrar" className={css.textButton}>Entrar de nuevo</a>
          : <button type="button" className={css.textButton} onClick={onEnter}>Entrar ahora</button>}
      </div>
    </section>
  )
}
