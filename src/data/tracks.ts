import type { Track } from '@/types/track'

// lufs: volumen percibido de cada pista, medido con scripts/medir-volumen.sh.
// El reproductor baja las más fuertes al nivel de src/lib/levels.ts.
// The Rain se subió 3,6 dB con un limitador suave (el original quedó en src/backingtracks/).

export const STATIC_TRACKS: Track[] = [
  { id: 's01', name: 'No Gravity',                artist: 'Kiko Loureiro',    url: '/backingtracks/01-no-gravity.mp3',    format: 'mp3', source: 'static', lufs: -11.3 },
  { id: 's02', name: 'Polideuco',                  artist: 'Alvaro Arriagada', url: '/backingtracks/02-polideuco.wav',     format: 'wav', source: 'static', lufs: -9.9 },
  { id: 's03', name: 'The Rain',                   artist: '',                 url: '/backingtracks/03-the-rain-nivelada.mp3', format: 'mp3', source: 'static', lufs: -16.1 },
  { id: 's04', name: 'Whiskpering',                artist: 'Kiko Loureiro',    url: '/backingtracks/04-whiskpering.mp3',   format: 'mp3', source: 'static', lufs: -10.0 },
  { id: 's05', name: 'No Desapareces',             artist: 'Alejandro Silva',  url: '/backingtracks/05-no-desapareces.wav',format: 'wav', source: 'static', lufs: -15.7 },
  { id: 's06', name: 'Curse of the Castle Dragon', artist: 'Paul Gilbert',     url: '/backingtracks/06-castle-dragon.wav', format: 'wav', source: 'static', lufs: -9.0 },
  { id: 's07', name: 'Check It Out',               artist: '',                 url: '/backingtracks/07-check-it-out.mp3',  format: 'mp3', source: 'static', lufs: -12.2 },
  { id: 's08', name: 'Rey Satán',                  artist: 'Alejandro Silva',  url: '/backingtracks/08-rey-satan.wav',     format: 'wav', source: 'static', lufs: -10.1 },
  { id: 's09', name: '80',                         artist: 'Alejandro Silva',  url: '/backingtracks/09-80.mp3',            format: 'mp3', source: 'static', lufs: -15.5 },
]
