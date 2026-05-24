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
    <div className="relative flex flex-col items-center justify-center w-full h-full overflow-hidden select-none">

      {/* Background radial glow */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 70% 60% at 50% 45%, rgba(160,160,160,0.07) 0%, transparent 70%)' }} />

      {/* Right edge divider */}
      <div className="absolute top-0 right-0 w-px h-full"
        style={{ background: 'linear-gradient(to bottom, transparent 0%, rgba(192,192,192,0.1) 30%, rgba(192,192,192,0.15) 50%, rgba(192,192,192,0.1) 70%, transparent 100%)' }} />

      <div className="flex flex-col items-center gap-7 px-10 w-full max-w-sm">

        {/* Logo with animated rings */}
        <div className="relative flex items-center justify-center">

          {/* Outer spin ring */}
          <div className="absolute rounded-full"
            style={{
              width: 300, height: 300,
              background: isPlaying
                ? 'conic-gradient(from 0deg, rgba(192,192,192,0), rgba(192,192,192,0.2) 25%, rgba(192,192,192,0) 50%, rgba(192,192,192,0.12) 75%, rgba(192,192,192,0) 100%)'
                : 'conic-gradient(from 0deg, rgba(80,80,80,0.04), rgba(80,80,80,0.06), rgba(80,80,80,0.04))',
              animation: `rotate ${isPlaying ? '4s' : '20s'} linear infinite`,
              transition: 'all 0.8s ease',
            }} />

          {/* Mid ring */}
          <div className="absolute rounded-full transition-all duration-1000"
            style={{
              width: 264, height: 264,
              border: `1px solid ${isPlaying ? 'rgba(192,192,192,0.18)' : 'rgba(100,100,100,0.08)'}`,
              boxShadow: isPlaying
                ? '0 0 50px rgba(192,192,192,0.12), 0 0 100px rgba(192,192,192,0.05)'
                : '0 0 20px rgba(100,100,100,0.04)',
            }} />

          {/* Logo container */}
          <div className="relative z-10 w-56 h-56 rounded-full flex items-center justify-center overflow-hidden"
            style={{ background: 'radial-gradient(circle at 38% 35%, rgba(35,35,35,0.95), rgba(5,5,5,0.98))', border: '1px solid rgba(255,255,255,0.06)' }}>
            <Image src="/logo.png" alt="Alvaro Arriagada" width={204} height={204} className="object-contain" priority />
          </div>

          {/* Pulse rings when playing */}
          {isPlaying && (<>
            <div className="absolute rounded-full border border-[rgba(192,192,192,0.07)]"
              style={{ width: 310, height: 310, animation: 'pulseExpand 2.2s ease-out infinite' }} />
            <div className="absolute rounded-full border border-[rgba(192,192,192,0.04)]"
              style={{ width: 340, height: 340, animation: 'pulseExpand 2.2s ease-out 0.9s infinite' }} />
          </>)}
        </div>

        {/* Track info */}
        <div className="text-center w-full">
          <p className="text-[9px] tracking-[0.5em] uppercase mb-2 transition-colors duration-500"
            style={{ color: isPlaying ? '#555' : '#2a2a2a' }}>
            {isPlaying ? 'Reproduciendo ahora' : track ? 'En cola' : 'Listo'}
          </p>
          <h2 className="text-[22px] font-bold leading-tight mb-1.5 transition-all duration-500"
            style={{
              color: isPlaying ? '#e0e0e0' : '#666',
              textShadow: isPlaying ? '0 0 30px rgba(192,192,192,0.25)' : 'none',
            }}>
            {track?.name ?? 'Alvaro Arriagada'}
          </h2>
          <p className="text-[13px] transition-colors duration-500" style={{ color: isPlaying ? '#555' : '#2a2a2a' }}>
            {track?.artist || 'Selecciona un track'}
          </p>
        </div>

        {/* Progress dots */}
        {totalTracks > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center max-w-[200px]">
            {Array.from({ length: Math.min(totalTracks, 12) }).map((_, i) => (
              <div key={i} className="rounded-full transition-all duration-300"
                style={{
                  width:  i === currentIndex % 12 ? 18 : 5,
                  height: 4,
                  borderRadius: 2,
                  background: i === currentIndex % 12
                    ? 'linear-gradient(to right, #777, #bbb)'
                    : 'rgba(255,255,255,0.07)',
                }} />
            ))}
          </div>
        )}

        {/* EQ visualizer when playing */}
        <div className="flex items-end justify-center gap-[3px]" style={{ height: 32 }}>
          {Array.from({ length: 16 }).map((_, i) => (
            <div key={i} className="rounded-full transition-opacity duration-500"
              style={{
                width: 3,
                height: '100%',
                background: 'linear-gradient(to top, rgba(192,192,192,0.5), rgba(192,192,192,0.08))',
                borderRadius: 2,
                transformOrigin: 'bottom',
                opacity: isPlaying ? 1 : 0.15,
                animation: isPlaying ? `eqPulse ${0.45 + (i % 5) * 0.12}s ease-in-out ${(i * 0.06).toFixed(2)}s infinite` : 'none',
              }} />
          ))}
        </div>

        {/* Format badge */}
        {track && (
          <div className="flex items-center gap-2">
            <span className="text-[10px] px-2 py-1 rounded font-mono uppercase tracking-widest"
              style={{ background: 'rgba(255,255,255,.03)', color: '#3a3a3a', border: '1px solid rgba(255,255,255,.05)' }}>
              {track.format}
            </span>
            {track.source === 'uploaded' && (
              <span className="text-[10px] px-2 py-1 rounded uppercase tracking-wider"
                style={{ background: 'rgba(192,192,192,.05)', color: '#444', border: '1px solid rgba(192,192,192,.08)' }}>
                Subido
              </span>
            )}
          </div>
        )}

      </div>

      <style>{`
        @keyframes pulseExpand {
          0%   { transform: scale(1); opacity: 0.5; }
          100% { transform: scale(1.12); opacity: 0; }
        }
      `}</style>
    </div>
  )
}
