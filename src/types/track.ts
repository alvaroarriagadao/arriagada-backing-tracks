export type TrackSource = 'static' | 'uploaded'

export type Track = {
  id: string
  name: string
  artist: string
  url: string           // /backingtracks/... o /api/pistas/archivo?id=... (privadas)
  format: string        // mp3, wav, m4a, flac
  mime?: string
  source: TrackSource
  storage_path?: string  // id de la pista subida (para borrarla)
  lufs?: number          // volumen percibido medido con scripts/medir-volumen.sh
}
