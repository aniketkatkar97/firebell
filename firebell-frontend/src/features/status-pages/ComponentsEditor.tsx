import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useFormContext } from 'react-hook-form';
import { useServices } from '@/api/hooks';
import type { ComponentStatus } from '@/api/types';
import { COMPONENT_STATUS_LABEL } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { MultiCombobox } from '@/components/ui/combobox';
import { Field } from '@/components/ui/field';
import { Select, Switch } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { zoneAbbr, toZone, viewerZone } from '@/lib/time';
import { blankComponent, type EditorValues } from './editorModel';

const STATUS_OPTIONS = (Object.keys(COMPONENT_STATUS_LABEL) as ComponentStatus[]).map((value) => ({
  value,
  label: COMPONENT_STATUS_LABEL[value],
}));

function ComponentRow({
  fieldId,
  index,
  total,
  readOnly,
  onMove,
  onRemove,
}: {
  fieldId: string;
  index: number;
  total: number;
  readOnly: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
}) {
  const {
    control,
    register,
    watch,
    formState: { errors },
  } = useFormContext<EditorValues>();
  const services = useServices();
  const sortable = useSortable({ id: fieldId, disabled: readOnly });
  const name = watch(`components.${index}.name`) || `component ${index + 1}`;
  const overrideOn = watch(`components.${index}.overrideOn`);
  const zone = viewerZone();
  const abbr = zoneAbbr(toZone(new Date().toISOString(), zone));

  return (
    <li
      ref={sortable.setNodeRef}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={
        sortable.isDragging
          ? 'relative z-10 rounded-sm border border-line bg-surface p-3 shadow-pop'
          : 'rounded-sm border border-line-2 bg-surface p-3'
      }
    >
      <div className="grid gap-3">
        <div className="flex items-start gap-1">
          {!readOnly && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Reorder ${name}. Press space, then the arrow keys.`}
              className="mt-6 cursor-grab touch-none"
              {...sortable.attributes}
              {...sortable.listeners}
            >
              <GripVertical />
            </Button>
          )}
          <Field
            label="Name"
            required
            className="min-w-0 flex-1"
            error={errors.components?.[index]?.name?.message}
          >
            <Input
              disabled={readOnly}
              placeholder="Checkout"
              {...register(`components.${index}.name`)}
            />
          </Field>
          {!readOnly && (
            // A pointer alternative to dragging (WCAG 2.5.7).
            <div className="mt-6 flex">
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Move ${name} up`}
                disabled={index === 0}
                onClick={() => onMove(index, index - 1)}
              >
                <ArrowUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Move ${name} down`}
                disabled={index === total - 1}
                onClick={() => onMove(index, index + 1)}
              >
                <ArrowDown />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Remove ${name}`} onClick={onRemove}>
                <Trash2 />
              </Button>
            </div>
          )}
        </div>

        <Controller
          control={control}
          name={`components.${index}.serviceIds`}
          render={({ field }) => (
            <Field
              label="Services"
              helper="Open incidents on these services set this component's status."
            >
              <MultiCombobox
                disabled={readOnly}
                value={field.value}
                onChange={field.onChange}
                placeholder="No services"
                options={(services.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
              />
            </Field>
          )}
        />

        <div className="grid gap-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Controller
              control={control}
              name={`components.${index}.overrideOn`}
              render={({ field }) => (
                <Switch
                  disabled={readOnly}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  aria-label={`Manual override for ${name}`}
                />
              )}
            />
            Manual override
          </label>
          {overrideOn && (
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <Controller
                control={control}
                name={`components.${index}.overrideStatus`}
                render={({ field }) => (
                  <Field label="Show as">
                    <Select
                      disabled={readOnly}
                      value={field.value}
                      onValueChange={field.onChange}
                      options={STATUS_OPTIONS}
                    />
                  </Field>
                )}
              />
              <Field label={`Until (${abbr})`} helper="Leave empty to keep it until you remove it.">
                <Input
                  type="datetime-local"
                  disabled={readOnly}
                  className="mono text-sm"
                  {...register(`components.${index}.overrideUntil`)}
                />
              </Field>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export function ComponentsEditor({ readOnly }: { readOnly: boolean }) {
  const { control } = useFormContext<EditorValues>();
  const { fields, append, remove, move } = useFieldArray({ control, name: 'components' });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = fields.findIndex((f) => f.id === active.id);
    const to = fields.findIndex((f) => f.id === over.id);
    if (from >= 0 && to >= 0) move(from, to);
  };

  return (
    <section aria-labelledby="sp-components" className="grid gap-3">
      <h2 id="sp-components" className="text-md font-semibold">
        Components
      </h2>
      {fields.length === 0 && (
        <p className="text-ink-3">Add the parts of your product customers care about.</p>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          <ul className="grid gap-3">
            {fields.map((field, index) => (
              <ComponentRow
                key={field.id}
                fieldId={field.id}
                index={index}
                total={fields.length}
                readOnly={readOnly}
                onMove={move}
                onRemove={() => remove(index)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {!readOnly && (
        <div>
          <Button icon={<Plus />} onClick={() => append(blankComponent(), { shouldFocus: true })}>
            Add component
          </Button>
        </div>
      )}
    </section>
  );
}
