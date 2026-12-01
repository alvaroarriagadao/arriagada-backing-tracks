'use client'

import { useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import { Eye, EyeOff, LogIn } from 'lucide-react'

export default function LoginScreen() {
  const [pwd, setPwd]       = useState('')
  const [show, setShow]     = useState(false)
  const [error, setError]   = useState(false)
  const [shaking, setShake] = useState(false)
  const [loading, setLoad]  = useState(false)
  const inputRef            = useRef<HTMLInputElement>(null)

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 600) }, [])

  const attempt = async () => {
    if (!pwd || loading) return
    setLoad(true)
    const ok = await fetch('/api/entrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pwd }),
    }).then(r => r.ok, () => false)

    if (ok) {
      // Carga completa, para que el servidor revise la sesión nueva
      window.location.replace('/')
      return
    }
    setError(true)
    setShake(true)
    setPwd('')
    setTimeout(() => setShake(false), 500)
    setLoad(false)
  }

  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter') attempt() }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: '#020202',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    }}>

      {/* Background radial glow */}
      <div style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(130,130,130,0.06) 0%, transparent 70%)',
      }} />

      {/* Card */}
      <div style={{
        position: 'relative', width: '100%', maxWidth: 380,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: 0, padding: '0 24px',
        animation: 'fadeUp 0.6s cubic-bezier(.22,1,.36,1) forwards',
      }}>

        {/* Logo with spinning ring */}
        <div style={{ position: 'relative', width: 140, height: 140, marginBottom: 32, flexShrink: 0 }}>
          {/* Outer ring — slow spin */}
          <div style={{
            position: 'absolute', inset: 0, borderRadius: '50%',
            background: 'conic-gradient(from 0deg, rgba(192,192,192,0), rgba(192,192,192,0.18) 30%, rgba(192,192,192,0) 60%, rgba(192,192,192,0.08) 80%, rgba(192,192,192,0) 100%)',
            animation: 'rotate 8s linear infinite',
          }} />
          {/* Inner border */}
          <div style={{
            position: 'absolute', inset: 4, borderRadius: '50%',
            border: '1px solid rgba(192,192,192,0.1)',
            boxShadow: '0 0 40px rgba(192,192,192,0.08)',
          }} />
          {/* Logo */}
          <div style={{
            position: 'absolute', inset: 10, borderRadius: '50%',
            overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'radial-gradient(circle at 38% 35%, rgba(28,28,28,0.95), rgba(5,5,5,1))',
          }}>
            <Image src="/logo.png" alt="Alvaro Arriagada" width={100} height={100} style={{ objectFit: 'contain' }} priority />
          </div>
        </div>

        {/* Title */}
        <p style={{ fontSize: 11, letterSpacing: '0.45em', color: '#333', textTransform: 'uppercase', marginBottom: 6 }}>
          Bienvenido
        </p>
        <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '0.15em', color: '#d0d0d0',
          textTransform: 'uppercase', textAlign: 'center', marginBottom: 4, lineHeight: 1.2 }}>
          Alvaro Arriagada
        </h1>
        <p style={{ fontSize: 10, letterSpacing: '0.38em', color: '#2a2a2a', textTransform: 'uppercase', marginBottom: 40 }}>
          Backing Tracks
        </p>

        {/* Divider */}
        <div style={{ width: '100%', height: 1, background: 'linear-gradient(to right, transparent, rgba(255,255,255,.06), transparent)', marginBottom: 32 }} />

        {/* Password input */}
        <div style={{
          width: '100%', position: 'relative', marginBottom: 12,
          animation: shaking ? 'shake 0.4s ease' : 'none',
        }}>
          <input
            ref={inputRef}
            type={show ? 'text' : 'password'}
            placeholder="Contraseña"
            value={pwd}
            onChange={e => { setPwd(e.target.value); setError(false) }}
            onKeyDown={onKey}
            style={{
              width: '100%', padding: '14px 48px 14px 20px',
              borderRadius: 14, border: `1px solid ${error ? 'rgba(248,113,113,0.4)' : 'rgba(255,255,255,0.07)'}`,
              background: error ? 'rgba(248,113,113,0.04)' : 'rgba(255,255,255,0.04)',
              color: '#d0d0d0', fontSize: 15, outline: 'none', boxSizing: 'border-box',
              letterSpacing: show ? 'normal' : '0.15em',
              transition: 'border-color 0.2s, background 0.2s',
            }}
          />
          <button
            onClick={() => setShow(s => !s)}
            style={{
              position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)',
              background: 'none', border: 'none', cursor: 'pointer',
              color: '#444', padding: 4, display: 'flex', alignItems: 'center',
            }}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {/* Error message */}
        <div style={{
          height: 20, marginBottom: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {error && (
            <p style={{ fontSize: 12, color: '#f87171', letterSpacing: '0.05em', animation: 'fadeIn .2s ease' }}>
              Contraseña incorrecta
            </p>
          )}
        </div>

        {/* Enter button */}
        <button
          onClick={attempt}
          disabled={!pwd || loading}
          style={{
            width: '100%', padding: '14px', borderRadius: 14, border: 'none', cursor: 'pointer',
            background: !pwd || loading ? 'rgba(255,255,255,.05)' : 'linear-gradient(135deg, #666, #b0b0b0)',
            color: !pwd || loading ? '#333' : '#000',
            fontSize: 13, fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            transition: 'all 0.2s',
            boxShadow: !pwd || loading ? 'none' : '0 4px 20px rgba(192,192,192,0.2)',
          }}
        >
          {loading
            ? <div style={{ width: 16, height: 16, border: '2px solid rgba(0,0,0,0.3)', borderTopColor: '#000', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
            : <><LogIn size={15} /> Entrar</>
          }
        </button>

      </div>

      <style>{`
        @keyframes fadeUp  { from { opacity:0; transform:translateY(20px) } to { opacity:1; transform:translateY(0) } }
        @keyframes fadeIn  { from { opacity:0 } to { opacity:1 } }
        @keyframes rotate  { from { transform:rotate(0deg) } to { transform:rotate(360deg) } }
        @keyframes spin    { to { transform:rotate(360deg) } }
        @keyframes shake   {
          0%,100% { transform:translateX(0) }
          20%     { transform:translateX(-8px) }
          40%     { transform:translateX(8px) }
          60%     { transform:translateX(-5px) }
          80%     { transform:translateX(5px) }
        }
      `}</style>
    </div>
  )
}
