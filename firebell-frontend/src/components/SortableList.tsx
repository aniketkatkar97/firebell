import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  sortableKeyboardCoordinates,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

function SortableRow({
  id,
  label,
  disabled,
  children,
}: {
  id: string;
  label: string;
  disabled?: boolean;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  const handle = disabled ? null : (
    <button
      ref={setActivatorNodeRef}
      type="button"
      aria-label={`Reorder ${label}`}
      className="grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-ink-3 transition-colors duration-150 hover:bg-surface-2 hover:text-ink active:cursor-grabbing"
      {...attributes}
      {...listeners}
    >
      <GripVertical aria-hidden />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform && { ...transform, x: 0 }),
        transition,
      }}
      className={cn('min-w-0', isDragging && 'relative z-10 opacity-90')}
    >
      {children(handle)}
    </li>
  );
}

/**
 * Vertical drag reorder. Space on the handle picks an item up, the arrow keys move it, Space drops
 * it and Escape cancels. `children` receives the handle to place inside each row.
 */
export function SortableList<T>({
  items,
  getId,
  getLabel,
  onMove,
  disabled,
  className,
  'aria-label': ariaLabel,
  children,
}: {
  items: T[];
  getId: (item: T) => string;
  getLabel: (item: T, index: number) => string;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
  className?: string;
  'aria-label': string;
  children: (item: T, index: number, handle: ReactNode) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(getId);

  const announcements = useMemo((): Announcements => {
    const name = (id: string | number) => {
      const index = ids.indexOf(String(id));
      return index >= 0 ? getLabel(items[index]!, index) : 'Item';
    };
    const place = (id: string | number) => `position ${ids.indexOf(String(id)) + 1}`;
    return {
      onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
      onDragOver: ({ active, over }) =>
        over ? `${name(active.id)} is over ${place(over.id)}.` : undefined,
      onDragEnd: ({ active, over }) =>
        over ? `${name(active.id)} dropped at ${place(over.id)}.` : `${name(active.id)} dropped.`,
      onDragCancel: ({ active }) => `Cancelled. ${name(active.id)} went back to where it was.`,
    };
  }, [ids, items, getLabel]);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from >= 0 && to >= 0) onMove(from, to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'Press Space to pick this item up. Use the up and down arrow keys to move it, Space to drop it, and Escape to cancel.',
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul aria-label={ariaLabel} className={cn('grid gap-2', className)}>
          {items.map((item, index) => (
            <SortableRow
              key={getId(item)}
              id={getId(item)}
              label={getLabel(item, index)}
              disabled={disabled}
            >
              {(handle) => children(item, index, handle)}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
