'use client'

import Image from 'next/image'
import type { Track } from '@/types/track'

interface Props {
  track: Track | null
  isPlaying: boolean
  totalTracks: number
  currentIndex: number
}

export default function NowPlaying({ track, isPlaying, totalTracks, currentIndex }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-8 h-full py-8 select-none">

      {/* Large logo with animated ring */}
      <div className="relative flex items-center justify-center">
        {/* Outer slow-spin gradient ring */}
        <div
          className="absolute rounded-full"
          style={{
            width: 280, height: 280,
            background: isPlaying
              ? 'conic-gradient(from 0deg, rgba(192,192,192,0) 0%, rgba(192,192,192,0.25) 30%, rgba(192,192,192,0) 60%, rgba(192,192,192,0.12) 80%, rgba(192,192,192,0) 100%)'
              : 'conic-gradient(from 0deg, rgba(100,100,100,0.05), rgba(100,100,100,0.08), rgba(100,100,100,0.05))',
            animation: isPlaying ? 'rotate 5s linear infinite' : 'rotate 20s linear infinite',
            transition: 'all 0.6s ease',
          }}
        />
        {/* Inner glow ring */}
        <div
          className="absolute rounded-full"
          style={{
            width: 248, height: 248,
            border: '1px solid rgba(192,192,192,0.12)',
            boxShadow: isPlaying
              ? '0 0 40px rgba(192,192,192,0.15), inset 0 0 40px rgba(0,0,0,0.6)'
              : '0 0 20px rgba(192,192,192,0.05), inset 0 0 20px rgba(0,0,0,0.8)',
            transition: 'box-shadow 0.8s ease',
          }}
        />
        {/* Logo */}
        <div className="relative z-10 w-52 h-52 rounded-full overflow-hidden flex items-center justify-center"
          style={{ background: 'radial-gradient(circle at 40% 35%, rgba(40,40,40,0.9), rgba(5,5,5,1))' }}>
          <Image src="/logo.png" alt="Alvaro Arriagada" width={192} height={192} className="object-contain" priority />
        </div>

        {/* Playing pulse rings */}
        {isPlaying && (
          <>
            <div className="absolute rounded-full border border-[rgba(192,192,192,0.08)]"
              style={{ width: 292, height: 292, animation: 'pulseExpand 2s ease-out infinite' }} />
            <div className="absolute rounded-full border border-[rgba(192,192,192,0.05)]"
              style={{ width: 320, height: 320, animation: 'pulseExpand 2s ease-out 0.7s infinite' }} />
          </>
        )}
      </div>

      {/* Track info */}
      <div className="text-center px-4 max-w-xs">
        {track ? (
          <>
            <p className="text-[10px] tracking-[0.4em] uppercase text-gray-700 mb-2">
              {isPlaying ? 'Reproduciendo' : 'En cola'}
            </p>
            <h2 className="text-xl font-bold text-gray-100 leading-tight mb-1"
              style={{ textShadow: isPlaying ? '0 0 20px rgba(192,192,192,0.2)' : 'none', transition: 'text-shadow 0.5s' }}>
              {track.name}
            </h2>
            {track.artist && (
              <p className="text-sm text-gray-500">{track.artist}</p>
            )}
            <div className="mt-3 flex items-center justify-center gap-2">
              <span className="text-[11px] px-2 py-0.5 rounded font-mono uppercase tracking-wider"
                style={{ background: 'rgba(255,255,255,.04)', color: '#555', border: '1px solid rgba(255,255,255,.05)' }}>
                {track.format}
              </span>
              {track.source === 'uploaded' && (
                <span className="text-[11px] px-2 py-0.5 rounded uppercase tracking-wider"
                  style={{ background: 'rgba(192,192,192,.06)', color: '#666', border: '1px solid rgba(192,192,192,.1)' }}>
                  Subido
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="text-[10px] tracking-[0.4em] uppercase text-gray-700 mb-2">Listo</p>
            <h2 className="text-lg font-bold text-gray-600">Selecciona un track</h2>
          </>
        )}
      </div>

      {/* Track counter */}
      <div className="flex items-center gap-3">
        {Array.from({ length: Math.min(totalTracks, 9) }).map((_, i) => (
          <div key={i} className="rounded-full transition-all duration-300"
            style={{
              width: i === currentIndex % 9 ? 20 : 6,
              height: 4,
              background: i === currentIndex % 9
                ? 'linear-gradient(to right, #888, #c0c0c0)'
                : 'rgba(255,255,255,0.08)',
              borderRadius: 2,
            }} />
        ))}
      </div>

      {/* Equalizer animation when playing */}
      {isPlaying && (
        <div className="flex items-end gap-1 h-10">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="w-1 rounded-full"
              style={{
                background: `linear-gradient(to top, rgba(192,192,192,0.6), rgba(192,192,192,0.15))`,
                animation: `eqPulse ${0.5 + (i % 4) * 0.15}s ease-in-out ${(i * 0.07).toFixed(2)}s infinite`,
                height: '100%',
                transformOrigin: 'bottom',
              }} />
          ))}
        </div>
      )}

      <style>{`
        @keyframes pulseExpand {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(1.15); opacity: 0; }
        }
      `}</style>
    </div>
  )
}
