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
import { GripVertical, Play, Pause, Trash2, Music2 } from 'lucide-react'
import type { Track } from '@/types/track'

interface ItemProps {
  track: Track
  index: number
  active: boolean
  playing: boolean
  onPlay: (i: number) => void
  onDelete: (track: Track) => void
}

function SortableTrack({ track, index, active, playing, onPlay, onDelete }: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: track.id })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1, zIndex: isDragging ? 50 : 'auto' }}
      className={`track-card group select-none ${active ? 'active' : ''} ${isDragging ? 'dragging' : ''}`}
    >
      {/* Drag handle */}
      <button
        {...attributes} {...listeners}
        onClick={e => e.stopPropagation()}
        className="shrink-0 text-[#2a2a2a] hover:text-[#555] transition-colors cursor-grab active:cursor-grabbing touch-none p-0.5"
      >
        <GripVertical size={16} />
      </button>

      {/* Index / state */}
      <div className="shrink-0 w-7 flex items-center justify-center">
        {active && playing ? (
          <div className="eq"><span /><span /><span /></div>
        ) : active ? (
          <button onClick={() => onPlay(index)}>
            <Pause size={13} fill="#aaa" color="#aaa" />
          </button>
        ) : (
          <>
            <span className="text-[12px] text-[#333] group-hover:hidden">{index + 1}</span>
            <button className="hidden group-hover:flex" onClick={() => onPlay(index)}>
              <Play size={13} fill="#aaa" color="#aaa" />
            </button>
          </>
        )}
      </div>

      {/* Icon dot */}
      <div className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
        style={{
          background: active ? 'rgba(192,192,192,0.08)' : 'rgba(255,255,255,0.03)',
          border: `1px solid ${active ? 'rgba(192,192,192,0.15)' : 'rgba(255,255,255,0.04)'}`,
        }}>
        <Music2 size={13} color={active ? '#aaa' : '#333'} />
      </div>

      {/* Info — clickable */}
      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onPlay(index)}>
        <p className={`text-[13px] font-semibold truncate transition-colors ${
          active ? 'text-silver' : 'text-[#555] group-hover:text-gray-200'
        }`}>
          {track.name}
        </p>
        {track.artist && (
          <p className="text-[11px] text-[#333] mt-0.5 truncate">{track.artist}</p>
        )}
      </div>

      {/* Badges + delete */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[10px] px-1.5 py-0.5 rounded font-mono uppercase tracking-wider hidden sm:block"
          style={{ background: 'rgba(255,255,255,.03)', color: '#333', border: '1px solid rgba(255,255,255,.04)' }}>
          {track.format}
        </span>
        <button
          onClick={e => { e.stopPropagation(); onDelete(track) }}
          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[#333] hover:text-red-400 hover:bg-red-400/10 transition-all"
          title="Quitar track"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  )
}

interface Props {
  tracks: Track[]
  currentIndex: number
  isPlaying: boolean
  onPlay: (i: number) => void
  onReorder: (tracks: Track[]) => void
  onDelete: (track: Track) => void
}

export default function TrackList({ tracks, currentIndex, isPlaying, onPlay, onReorder, onDelete }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const onDragEnd = useCallback((e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const from = tracks.findIndex(t => t.id === active.id)
    const to   = tracks.findIndex(t => t.id === over.id)
    onReorder(arrayMove(tracks, from, to))
  }, [tracks, onReorder])

  if (tracks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
        <Music2 size={32} color="#222" />
        <p className="text-[13px] text-[#333]">No hay tracks aún</p>
        <p className="text-[11px] text-[#2a2a2a]">Sube tu primer backing track</p>
      </div>
    )
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={tracks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2">
          {tracks.map((t, i) => (
            <SortableTrack
              key={t.id} track={t} index={i}
              active={i === currentIndex}
              playing={i === currentIndex && isPlaying}
              onPlay={onPlay}
              onDelete={onDelete}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
