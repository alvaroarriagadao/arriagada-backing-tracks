'use client'

import { useCallback } from 'react'
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable, arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, Clock, GripVertical, Pause, Play, RotateCw, Trash2 } from 'lucide-react'
import { percent, type LoadState } from '@/lib/track-loader'
import type { ControlTrack as ListTrack } from '@/lib/control-types'
import css from './player.module.css'

interface ItemProps {
  track: ListTrack
  index: number
  active: boolean
  playing: boolean
  disabled: boolean
  state: LoadState | undefined
  onPlay: (id: string) => void
  onDelete?: (id: string) => void
}

function statusText(state: LoadState | undefined) {
  switch (state?.status) {
    case 'ready': return 'Lista'
    case 'loading': return `Cargando ${percent(state)} %`
    case 'failed': return 'No cargó, reintentar'
    case 'waiting': return state.retrying ? 'Sin conexión, reintentando' : 'En espera'
    default: return 'Revisando'
  }
}

function SortableTrack({ track, index, active, playing, disabled, state, onPlay, onDelete }: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: track.id, disabled })
  const status = state?.status ?? 'checking'
  const progress = percent(state)

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={css.track}
      data-active={active || undefined}
      data-status={status}
      data-dragging={isDragging || undefined}
    >
      <button type="button" {...attributes} {...listeners} className={css.grip} disabled={disabled} aria-label={`Mover ${track.name}`}>
        <GripVertical size={22} />
      </button>

      <button type="button" className={css.trackMain} disabled={disabled} onClick={() => onPlay(track.id)} aria-current={active || undefined}>
        <span className={css.badge} style={{ '--progress': `${progress}%` } as React.CSSProperties} aria-hidden>
          {status === 'ready' ? (playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />)
            : status === 'loading' ? <span className={css.badgeNumber}>{progress}</span>
            : status === 'failed' ? <RotateCw size={20} />
            : <Clock size={20} />}
        </span>
        <span className={css.trackText}>
          <span className={css.trackName}>{index + 1}. {track.name}</span>
          {track.artist && <span className={css.trackArtist}>{track.artist}</span>}
        </span>
        <span className={css.trackStatus}>
          {status === 'ready' && <Check size={20} strokeWidth={3} aria-hidden />}
          {statusText(state)}
        </span>
      </button>

      {onDelete && (
        <button type="button" className={css.remove} onClick={() => onDelete(track.id)} aria-label={`Quitar ${track.name}`} title="Quitar pista">
          <Trash2 size={18} />
        </button>
      )}
    </li>
  )
}

interface Props {
  tracks: ListTrack[]
  currentId: string | null
  isPlaying: boolean
  items: Readonly<Record<string, LoadState>>
  disabled?: boolean
  onPlay: (id: string) => void
  onReorder: (ids: string[]) => void
  onDelete?: (id: string) => void
}

export default function TrackList({ tracks, currentId, isPlaying, items, disabled = false, onPlay, onReorder, onDelete }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const onDragEnd = useCallback((e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const from = tracks.findIndex(t => t.id === active.id)
    const to   = tracks.findIndex(t => t.id === over.id)
    onReorder(arrayMove(tracks, from, to).map(t => t.id))
  }, [tracks, onReorder])

  if (tracks.length === 0) return <p className={css.empty}>No hay pistas en el set list.</p>

  return (
    <DndContext id="set-list" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={tracks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <ol className={css.tracks}>
          {tracks.map((t, i) => (
            <SortableTrack
              key={t.id} track={t} index={i}
              active={t.id === currentId}
              playing={t.id === currentId && isPlaying}
              disabled={disabled}
              state={items[t.id]}
              onPlay={onPlay}
              onDelete={onDelete}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}
