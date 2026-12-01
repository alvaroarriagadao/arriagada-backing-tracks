import waveforms from './waveforms.json'

export type SongDoc = {
  id: string
  song: string // nombre de la canción: sirve para todas sus versiones
  name: string
  detail: string
  pdf: string | null
  pages: string[]
  pageSize: [number, number]
  uploaded?: boolean
}

export type Song = {
  id: string
  name: string
  version: string
  url: string
  duration: number
  peaks: number[]
  uploaded?: boolean
}

const key = (name: string) => name.trim().toLocaleLowerCase('es')

export function docsFor(songName: string, docs: SongDoc[]): SongDoc[] {
  return docs.filter(d => key(d.song) === key(songName))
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

const song = (
  id: keyof typeof waveforms, ext: string, name: string, version: string,
): Song => ({ id, name, version, url: `/songs/audio/${id}.${ext}`, ...waveforms[id] })

// Este es el orden predeterminado; las canciones subidas desde la página van después. Cada músico puede cambiarlo en su navegador.
export const SONGS: Song[] = [
  song('superficial', 'mp3', 'Superficial', ''),
  song('polideuco-v2', 'mp3', 'Polideuco', 'Versión 2'),
  song('polideuco-bateria-nueva', 'm4a', 'Polideuco', 'Batería nueva'),
  song('polideuco-ensayo', 'mp3', 'Polideuco', 'Ensayo, Quad Pro'),
  song('excalibur', 'mp3', 'Excalibur', ''),
]
