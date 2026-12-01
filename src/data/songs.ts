import waveforms from './waveforms.json'

export type SongDoc = {
  id: string
  song: string
  name: string
  detail: string
  pdf: string
  pages: string[]
  pageSize: [number, number]
}

export type Song = {
  id: string
  name: string
  version: string
  url: string
  duration: number
  peaks: number[]
  docs: string[]
}

const pages = (slug: string, total: number) =>
  Array.from({ length: total }, (_, i) => `/songs/docs/${slug}-${i + 1}.webp`)

// Los PDF se muestran como imágenes porque los celulares no los abren bien dentro de la página.
export const DOCS: SongDoc[] = [
  {
    id: 'guia-armonica',
    song: 'Polideuco',
    name: 'Guía armónica',
    detail: 'acordes y estructura, 175 BPM',
    pdf: '/songs/docs/polideuco-guia-armonica.pdf',
    pages: pages('polideuco-guia', 2),
    pageSize: [1275, 1650],
  },
  {
    id: 'bajo',
    song: 'Polideuco',
    name: 'Bajo',
    detail: 'partitura y tablatura, 175 BPM',
    pdf: '/songs/docs/polideuco-bajo.pdf',
    pages: pages('polideuco-bajo', 8),
    pageSize: [1405, 1989],
  },
]

const POLIDEUCO_DOCS = ['guia-armonica', 'bajo']

const song = (
  id: keyof typeof waveforms, ext: string, name: string, version: string, docs: string[] = [],
): Song => ({ id, name, version, url: `/songs/audio/${id}.${ext}`, docs, ...waveforms[id] })

// Este es el orden predeterminado. Cada músico puede cambiarlo en su navegador.
export const SONGS: Song[] = [
  song('superficial', 'mp3', 'Superficial', ''),
  song('polideuco-v2', 'mp3', 'Polideuco', 'Versión 2', POLIDEUCO_DOCS),
  song('polideuco-bateria-nueva', 'm4a', 'Polideuco', 'Batería nueva', POLIDEUCO_DOCS),
  song('polideuco-ensayo', 'mp3', 'Polideuco', 'Ensayo, Quad Pro', POLIDEUCO_DOCS),
  song('excalibur', 'mp3', 'Excalibur', ''),
]
