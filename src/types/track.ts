export type TrackSource = 'static' | 'uploaded'

export type Track = {
  id: string
  name: string
  artist: string
  url: string         // /backingtracks/... or Supabase public URL
  format: 'mp3' | 'wav'
  source: TrackSource
  storage_path?: string  // only for uploaded tracks (for deletion)
  lufs?: number          // volumen percibido medido con scripts/medir-volumen.sh
}
