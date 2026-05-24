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
import { GripVertical, Play, Pause } from 'lucide-react'
import type { Track } from '@/data/tracks'

interface ItemProps {
  track: Track
  index: number
  active: boolean
  playing: boolean
  onPlay: (i: number) => void
}

function SortableTrack({ track, index, active, playing, onPlay }: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: track.id })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? .4 : 1 }}
      onClick={() => onPlay(index)}
      className={`track-card group select-none ${active ? 'active' : ''} ${isDragging ? 'dragging' : ''}`}
    >
      {/* Drag handle */}
      <button
        {...attributes} {...listeners}
        onClick={e => e.stopPropagation()}
        className="shrink-0 p-1 -ml-1 text-gray-700 hover:text-gray-500 transition-colors cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical size={15} />
      </button>

      {/* Index / state indicator */}
      <div className="shrink-0 w-7 flex items-center justify-center">
        {active && playing ? (
          <div className="eq"><span /><span /><span /></div>
        ) : (
          <span className="text-xs text-gray-700 group-hover:hidden">{index + 1}</span>
        )}
        {!active && (
          <span className="hidden group-hover:flex items-center justify-center w-full">
            <Play size={13} fill="#aaa" color="#aaa" />
          </span>
        )}
        {active && !playing && (
          <Pause size={13} fill="#aaa" color="#aaa" />
        )}
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className={`text-[13px] font-semibold truncate ${active ? 'text-silver' : 'text-gray-400 group-hover:text-gray-200'} transition-colors`}>
          {track.name}
        </p>
        {track.artist && (
          <p className="text-[11px] text-gray-700 mt-0.5 truncate">{track.artist}</p>
        )}
      </div>

      {/* Format badge */}
      <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-mono uppercase tracking-wider"
        style={{ background: 'rgba(255,255,255,.04)', color: '#555', border: '1px solid rgba(255,255,255,.05)' }}>
        {track.format}
      </span>
    </div>
  )
}

interface Props {
  tracks: Track[]
  currentIndex: number
  isPlaying: boolean
  onPlay: (i: number) => void
  onReorder: (tracks: Track[]) => void
}

export default function TrackList({ tracks, currentIndex, isPlaying, onPlay, onReorder }: Props) {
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

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={tracks.map(t => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2">
          {tracks.map((t, i) => (
            <SortableTrack key={t.id} track={t} index={i} active={i === currentIndex} playing={i === currentIndex && isPlaying} onPlay={onPlay} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
