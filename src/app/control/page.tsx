import type { Metadata, Viewport } from 'next'
import { Jost } from 'next/font/google'
import RemoteControl from '@/components/player/RemoteControl'

const jost = Jost({ subsets: ['latin'], weight: ['400', '500', '600'] })

export const metadata: Metadata = {
  title: 'Control | Alvaro Arriagada',
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { themeColor: '#03060b', viewportFit: 'cover' }

export default function ControlPage() {
  return <div className={jost.className}><RemoteControl /></div>
}
