import type { LoadState } from '@/lib/track-loader'
import type { Track } from '@/types/track'

export type ControlTrack = Pick<Track, 'id' | 'name' | 'artist'>

/** Lo que el computador le muestra al celular. */
export type PlayerState = {
  tracks: ControlTrack[]
  items: Record<string, LoadState>
  currentId: string | null
  playing: boolean
  time: number
  duration: number
  needsClick: boolean // el navegador bloquea el sonido hasta que alguien haga clic en el computador
  volume: number      // de 0 a 100
}

// Cada orden dice el resultado final ("pausar"), no el cambio ("alternar"):
// así repetirla no hace nada distinto.
export type Action =
  | { type: 'play'; id: string }
  | { type: 'pause' }
  | { type: 'restart' }
  | { type: 'select'; id: string }   // elegir sin reproducir
  | { type: 'seek'; time: number }   // ir a un segundo de la canción actual
  | { type: 'order'; ids: string[] }
  | { type: 'volume'; value: number }

export type Command = { key: string; at: number; action: Action }
export type HostMessage = PlayerState & { done: string[] }
export type RemoteMessage = { commands: Command[] }

/** Una orden que tarda más que esto se descarta: no debe partir una canción sola en vivo. */
export const COMMAND_MS = 4000
