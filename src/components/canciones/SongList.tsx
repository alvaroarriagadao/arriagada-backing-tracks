'use client'

import { memo } from 'react'
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable, arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Pause, Play } from 'lucide-react'
import { docsFor, type Song, type SongDoc } from '@/data/songs'
import { formatTime } from '@/lib/format-time'
import css from './canciones.module.css'

interface RowProps {
  song: Song
  scores: number
  active: boolean
  playing: boolean
  onPick: (id: string) => void
}

function SongRow({ song, scores, active, playing, onPick }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: song.id })
  const fullName = song.version ? `${song.name}, ${song.version}` : song.name

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={css.song}
      data-active={active || undefined}
      data-dragging={isDragging || undefined}
    >
      <button
        type="button"
        className={css.songMain}
        onClick={() => onPick(song.id)}
        aria-label={`${playing ? 'Pausar' : 'Reproducir'} ${fullName}`}
      >
        <span className={css.songIcon}>
          {playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
        </span>
        <span className={css.songText}>
          <span className={css.songName}>{song.name}</span>
          {song.version && <span className={css.songVersion}>{song.version}</span>}
        </span>
        <span className={css.songMeta}>
          <span>{formatTime(song.duration)}</span>
          {scores > 0 && (
            <span className={css.songDocs}>{scores === 1 ? '1 partitura' : `${scores} partituras`}</span>
          )}
        </span>
      </button>
      <button
        type="button"
        {...attributes}
        {...listeners}
        className={css.grip}
        aria-label={`Mover ${fullName}`}
        title="Arrastra para cambiar el orden"
      >
        <GripVertical size={22} />
      </button>
    </li>
  )
}

interface Props {
  songs: Song[]
  docs: SongDoc[]
  currentId: string
  playing: boolean
  onPick: (id: string) => void
  onReorder: (ids: string[]) => void
}

function SongList({ songs, docs, currentId, playing, onPick, onReorder }: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = songs.map(s => s.id)

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <DndContext id="canciones" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className={css.songs}>
          {songs.map(song => (
            <SongRow
              key={song.id}
              song={song}
              scores={docsFor(song.name, docs).length}
              active={song.id === currentId}
              playing={song.id === currentId && playing}
              onPick={onPick}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

export default memo(SongList)
