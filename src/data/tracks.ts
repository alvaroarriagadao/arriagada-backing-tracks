export type Track = {
  id: string
  name: string
  artist: string
  file: string
  format: 'mp3' | 'wav'
}

export const TRACKS: Track[] = [
  { id: '01', name: 'No Gravity',                    artist: 'Kiko Loureiro',     file: '/backingtracks/01-no-gravity.mp3',       format: 'mp3' },
  { id: '02', name: 'Polideuco',                      artist: 'Alvaro Arriagada',  file: '/backingtracks/02-polideuco.wav',         format: 'wav' },
  { id: '03', name: 'The Rain',                       artist: '',                  file: '/backingtracks/03-the-rain.mp3',          format: 'mp3' },
  { id: '04', name: 'Whiskpering',                    artist: 'Kiko Loureiro',     file: '/backingtracks/04-whiskpering.mp3',       format: 'mp3' },
  { id: '05', name: 'No Desapareces',                 artist: 'Alejandro Silva',   file: '/backingtracks/05-no-desapareces.wav',    format: 'wav' },
  { id: '06', name: 'Curse of the Castle Dragon',     artist: 'Paul Gilbert',      file: '/backingtracks/06-castle-dragon.wav',     format: 'wav' },
  { id: '07', name: 'Check It Out',                   artist: '',                  file: '/backingtracks/07-check-it-out.mp3',      format: 'mp3' },
  { id: '08', name: 'Rey Satán',                      artist: 'Alejandro Silva',   file: '/backingtracks/08-rey-satan.wav',         format: 'wav' },
  { id: '09', name: '80',                             artist: 'Alejandro Silva',   file: '/backingtracks/09-80.mp3',               format: 'mp3' },
  { id: '10', name: 'No Desapareces (Alt)',           artist: 'Alejandro Silva',   file: '/backingtracks/10-no-desapareces-v2.wav', format: 'wav' },
]
