import type { Metadata } from 'next'
import { Jost } from 'next/font/google'
import SongBook from '@/components/canciones/SongBook'

const jost = Jost({ subsets: ['latin'], weight: ['400', '500', '600'] })

const title = 'Alvaro Arriagada | Canciones para sacar'
const description = 'Canciones, partituras y tablaturas para los músicos. Cambia el tempo y repite tramos.'

export const metadata: Metadata = {
  metadataBase: new URL('https://arriagada-backing-tracks.vercel.app'),
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'es_CL', url: '/canciones', images: ['/songs/logo-600.jpg'] },
}

export default function CancionesPage() {
  return (
    <div className={jost.className}>
      <SongBook />
    </div>
  )
}
