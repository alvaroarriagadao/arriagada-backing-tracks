'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { Download, ZoomIn, ZoomOut } from 'lucide-react'
import { DOCS, type Song } from '@/data/songs'
import css from './canciones.module.css'

const ZOOMS = [60, 80, 100, 130, 160, 200]

function ScoreViewer({ song }: { song: Song }) {
  const [docId, setDocId] = useState(DOCS[0].id)
  const [zoom, setZoom] = useState(100)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Si la canción no tiene partituras, se pueden abrir las de otra sin cambiar lo que suena.
  const [browse, setBrowse] = useState<{ from: string; song: string } | null>(null)

  const docs = song.docs.length > 0
    ? DOCS.filter(d => song.docs.includes(d.id))
    : DOCS.filter(d => browse?.from === song.id && d.song === browse.song)
  const doc = docs.find(d => d.id === docId) ?? docs[0]
  const shownId = doc?.id

  useEffect(() => { scrollRef.current?.scrollTo(0, 0) }, [shownId])

  if (!doc) {
    const others = [...new Set(DOCS.map(d => d.song))]
    return (
      <div className={css.noScore}>
        <p>{song.name} todavía no tiene partituras.</p>
        {others.map(name => (
          <button key={name} type="button" onClick={() => setBrowse({ from: song.id, song: name })}>
            Ver partituras de {name}
          </button>
        ))}
      </div>
    )
  }

  const level = ZOOMS.indexOf(zoom)

  return (
    <div className={css.score}>
      <div className={css.scoreBar}>
        <div className={css.scoreTabs} role="group" aria-label="Partituras">
          {docs.map(d => (
            <button key={d.id} type="button" aria-pressed={d.id === doc.id} onClick={() => setDocId(d.id)}>
              {d.name}
            </button>
          ))}
        </div>
        <p className={css.scoreDetail}>{doc.song}: {doc.detail}</p>
        <div className={css.scoreTools}>
          <button type="button" aria-label="Alejar" title="Alejar" disabled={level === 0}
            onClick={() => setZoom(ZOOMS[level - 1])}><ZoomOut size={22} /></button>
          <button type="button" aria-label="Acercar" title="Acercar" disabled={level === ZOOMS.length - 1}
            onClick={() => setZoom(ZOOMS[level + 1])}><ZoomIn size={22} /></button>
          <a href={doc.pdf} download aria-label={`Descargar PDF: ${doc.name}`} title="Descargar PDF">
            <Download size={22} /><span>PDF</span>
          </a>
        </div>
      </div>
      <div ref={scrollRef} className={css.pages} tabIndex={0} role="region" aria-label={`Partitura: ${doc.name}`}>
        {doc.pages.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- ya vienen optimizadas en webp
          <img
            key={src}
            src={src}
            alt={`${doc.name}, página ${i + 1} de ${doc.pages.length}`}
            width={doc.pageSize[0]}
            height={doc.pageSize[1]}
            loading={i < 2 ? 'eager' : 'lazy'}
            style={{ '--zoom': zoom / 100 } as React.CSSProperties}
            draggable={false}
          />
        ))}
      </div>
    </div>
  )
}

export default memo(ScoreViewer)
