import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useMemo, useState } from 'react';
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type UseFormRegister,
} from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useMembers, useSaveSchedule, type ScheduleInput } from '@/api/hooks';
import { weekdaySchema } from '@/api/schemas';
import type { Schedule, ScheduleLayer } from '@/api/types';
import { Avatar, AvatarStack } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { SortableList } from '@/components/SortableList';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Field, FormError } from '@/components/ui/field';
import { Select } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { applyProblem } from '@/lib/forms';
import { formatDate, toZone, allTimeZones, zoneAbbr } from '@/lib/time';

const WEEKDAYS = weekdaySchema.options;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const restrictionSchema = z
  .object({
    days: z.array(weekdaySchema).min(1, 'Choose at least one day.'),
    from: z.string().regex(TIME, 'Enter a time.'),
    to: z.string().regex(TIME, 'Enter a time.'),
  })
  .refine((r) => r.to > r.from, { path: ['to'], message: 'End must be after start.' });

const layerSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  rotation: z.enum(['daily', 'weekly']),
  handoffTime: z.string().regex(TIME, 'Enter a time.'),
  startDate: z.string().min(1, 'Choose a date.'),
  participants: z
    .array(z.object({ id: z.string(), name: z.string(), avatarColor: z.string().optional() }))
    .min(1, 'Add at least one person.'),
  restrictions: z.array(restrictionSchema),
});

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  timeZone: z.string().min(1, 'Choose a time zone.'),
  layers: z.array(layerSchema),
});
type Values = z.infer<typeof schema>;

function toValues(schedule: Schedule): Values {
  return {
    name: schedule.name,
    timeZone: schedule.timeZone,
    layers: schedule.layers.map((l) => ({
      name: l.name,
      rotation: l.rotation,
      handoffTime: l.handoffTime,
      startDate: toZone(l.start, schedule.timeZone).toFormat('yyyy-LL-dd'),
      participants: l.participants.map((p) => ({
        id: p.id,
        name: p.name,
        avatarColor: p.avatarColor,
      })),
      restrictions: l.restrictions ?? [],
    })),
  };
}

function toInput(values: Values): ScheduleInput {
  return {
    name: values.name,
    timeZone: values.timeZone,
    layers: values.layers.map((l) => {
      const [hour = 0, minute = 0] = l.handoffTime.split(':').map(Number);
      return {
        name: l.name,
        rotation: l.rotation,
        handoffTime: l.handoffTime,
        start: DateTime.fromISO(l.startDate, { zone: values.timeZone })
          .set({ hour, minute })
          .toUTC()
          .toISO()!,
        participants: l.participants.map(({ id, name }) => ({ id, name })),
        restrictions: l.restrictions.length ? l.restrictions : undefined,
      };
    }),
  };
}

/** Names reported by the server, mapped from `layers.0.name` to the form's own fields. */
function serverFields(values: Values) {
  const fields = ['name', 'timeZone'];
  values.layers.forEach((_, i) => {
    for (const f of ['name', 'rotation', 'handoffTime', 'startDate', 'participants']) {
      fields.push(`layers.${i}.${f}`);
    }
  });
  return fields;
}

function Restrictions({
  index,
  control,
  register,
  errors,
}: {
  index: number;
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors: ReturnType<typeof useLayerErrors>;
}) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `layers.${index}.restrictions`,
    keyName: 'key',
  });
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-sm font-medium">Restrictions</span>
          <p className="text-xs text-ink-3">
            Optional. Limits this layer to certain days and hours.
          </p>
        </div>
        <Button
          size="compact"
          icon={<Plus />}
          onClick={() =>
            append({ days: ['mon', 'tue', 'wed', 'thu', 'fri'], from: '09:00', to: '17:00' })
          }
        >
          Add restriction
        </Button>
      </div>
      {fields.map((field, r) => {
        const error = errors?.restrictions?.[r];
        return (
          <div
            key={field.key}
            className="grid gap-2 rounded-sm border border-line-2 bg-sunken p-2.5"
          >
            <Controller
              control={control}
              name={`layers.${index}.restrictions.${r}.days`}
              render={({ field: days }) => (
                <div role="group" aria-label="Days" className="flex flex-wrap gap-1">
                  {WEEKDAYS.map((day) => {
                    const on = days.value.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          days.onChange(
                            on
                              ? days.value.filter((d) => d !== day)
                              : WEEKDAYS.filter((d) => d === day || days.value.includes(d)),
                          )
                        }
                        className={cn(
                          'h-7 min-w-9 rounded-sm border px-1.5 text-xs font-medium capitalize transition-colors duration-150',
                          on
                            ? 'border-brand bg-brand-soft text-brand-ink'
                            : 'border-line bg-surface text-ink-2 hover:border-ink-3',
                        )}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              )}
            />
            {error?.days?.message && <FormError>{error.days.message}</FormError>}
            <div className="flex flex-wrap items-end gap-2">
              <Field label="From" error={error?.from?.message} className="w-[120px]">
                <Input type="time" {...register(`layers.${index}.restrictions.${r}.from`)} />
              </Field>
              <Field label="To" error={error?.to?.message} className="w-[120px]">
                <Input type="time" {...register(`layers.${index}.restrictions.${r}.to`)} />
              </Field>
              <Button
                variant="ghost"
                size="icon"
                icon={<X />}
                aria-label={`Remove restriction ${r + 1}`}
                onClick={() => remove(r)}
                className="ml-auto"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function useLayerErrors(form: ReturnType<typeof useForm<Values>>, index: number) {
  return form.formState.errors.layers?.[index];
}

function Participants({
  index,
  control,
  error,
}: {
  index: number;
  control: Control<Values>;
  error?: string;
}) {
  const members = useMembers();
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: `layers.${index}.participants`,
    keyName: 'key',
  });
  const options = (members.data ?? [])
    .filter((m) => !fields.some((f) => f.id === m.user.id))
    .map((m) => ({
      value: m.user.id,
      label: m.user.name,
      icon: <Avatar user={m.user} size="sm" decorative />,
    }));
  return (
    <div className="grid gap-2">
      <div>
        <span className="text-sm font-medium">Participants</span>
        <p className="text-xs text-ink-3">The rotation goes through them in this order.</p>
      </div>
      {fields.length > 0 && (
        <SortableList
          aria-label="Participants"
          className="gap-1"
          items={fields}
          getId={(f) => f.key}
          getLabel={(f) => f.name}
          onMove={move}
        >
          {(field, i, handle) => (
            <div className="flex items-center gap-2 rounded-sm border border-line-2 bg-surface py-0.5 pr-1 pl-0.5">
              {handle}
              <span className="mono w-5 text-center text-xs text-ink-3">{i + 1}</span>
              <Avatar user={field} size="sm" decorative />
              <span className="min-w-0 flex-1 truncate text-sm">{field.name}</span>
              <Button
                variant="ghost"
                size="icon-compact"
                icon={<X />}
                aria-label={`Remove ${field.name}`}
                onClick={() => remove(i)}
              />
            </div>
          )}
        </SortableList>
      )}
      <Combobox
        aria-label={`Add a person to layer ${index + 1}`}
        value={null}
        placeholder="Add a person"
        searchPlaceholder="Search people"
        options={options}
        onChange={(id) => {
          const user = members.data?.find((m) => m.user.id === id)?.user;
          if (user) append({ id: user.id, name: user.name, avatarColor: user.avatarColor });
        }}
      />
      {error && <FormError>{error}</FormError>}
    </div>
  );
}

function LayerCard({
  index,
  form,
  zoneLabel,
  onRemove,
}: {
  index: number;
  form: ReturnType<typeof useForm<Values>>;
  zoneLabel: string;
  onRemove: () => void;
}) {
  const errors = useLayerErrors(form, index);
  const name = useWatch({ control: form.control, name: `layers.${index}.name` });
  const participantsError = errors?.participants?.root?.message ?? errors?.participants?.message;
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-md border border-line bg-surface p-3.5">
      <legend className="sr-only">{name || `Layer ${index + 1}`}</legend>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <span className="mono grid size-5 place-items-center rounded-full bg-surface-2 text-xs text-ink-2">
            {index + 1}
          </span>
          {name || 'New layer'}
        </h3>
        <Button
          variant="ghost"
          size="compact"
          icon={<Trash2 />}
          aria-label={`Remove layer ${name || index + 1}`}
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Layer name" error={errors?.name?.message}>
          <Input {...form.register(`layers.${index}.name`)} />
        </Field>
        <Controller
          control={form.control}
          name={`layers.${index}.rotation`}
          render={({ field }) => (
            <Field label="Rotation" error={errors?.rotation?.message}>
              <Select
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  { value: 'daily', label: 'Daily' },
                  { value: 'weekly', label: 'Weekly' },
                ]}
              />
            </Field>
          )}
        />
        <Field label="Handoff time" error={errors?.handoffTime?.message} helper={zoneLabel}>
          <Input type="time" {...form.register(`layers.${index}.handoffTime`)} />
        </Field>
        <Field label="Start date" error={errors?.startDate?.message} helper={zoneLabel}>
          <Input type="date" {...form.register(`layers.${index}.startDate`)} />
        </Field>
      </div>
      <Participants index={index} control={form.control} error={participantsError} />
      <Restrictions index={index} control={form.control} register={form.register} errors={errors} />
    </fieldset>
  );
}

/** Admin+: name, zone and layers, saved together with a PUT. */
export function LayersEditor({ schedule }: { schedule: Schedule }) {
  const save = useSaveSchedule(schedule.id);
  const [formError, setFormError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: toValues(schedule),
  });
  const { isDirty } = form.formState;
  const errors = form.formState.errors;
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'layers',
    keyName: 'key',
  });
  const zones = useMemo(() => allTimeZones().map((z) => ({ value: z, label: z })), []);
  const timeZone = form.watch('timeZone');
  const abbr = zoneAbbr(DateTime.now().setZone(timeZone));

  // Keep up with changes from elsewhere, unless there are unsaved edits to protect.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(toValues(schedule));
  }, [schedule, form]);

  return (
    <form
      noValidate
      className="grid max-w-[760px] gap-3"
      onSubmit={form.handleSubmit((values) => {
        setFormError(undefined);
        save.mutate(toInput(values), {
          onSuccess: (saved) => {
            toast.success(`${saved.name} saved`);
            form.reset(toValues(saved));
          },
          onError: (e) =>
            setFormError(applyProblem(e, form.setError, serverFields(values)) ?? undefined),
        });
      })}
    >
      <div className="grid gap-3 rounded-md border border-line bg-surface p-3.5 sm:grid-cols-2">
        <Field label="Schedule name" error={errors.name?.message}>
          <Input {...form.register('name')} />
        </Field>
        <Controller
          control={form.control}
          name="timeZone"
          render={({ field }) => (
            <Field label="Time zone" error={errors.timeZone?.message}>
              <Combobox
                value={field.value}
                onChange={field.onChange}
                searchPlaceholder="Search time zones"
                options={zones}
              />
            </Field>
          )}
        />
      </div>
      {fields.length === 0 && (
        <EmptyState>This schedule has no layers yet, so nobody is on call from it.</EmptyState>
      )}
      {fields.map((field, i) => (
        <LayerCard
          key={field.key}
          index={i}
          form={form}
          zoneLabel={`In the schedule's zone, ${abbr}.`}
          onRemove={() => remove(i)}
        />
      ))}
      <p className="text-xs text-ink-3">
        When layers overlap, the one lower in this list wins, and overrides beat every layer.
      </p>
      {formError && <FormError>{formError}</FormError>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          icon={<Plus />}
          onClick={() =>
            append({
              name: `Layer ${fields.length + 1}`,
              rotation: 'weekly',
              handoffTime: '09:00',
              startDate: DateTime.now().setZone(timeZone).toFormat('yyyy-LL-dd'),
              participants: [],
              restrictions: [],
            })
          }
        >
          Add layer
        </Button>
        <Button type="submit" variant="primary" disabled={!isDirty} loading={save.isPending}>
          Save schedule
        </Button>
      </div>
    </form>
  );
}

function restrictionText(r: NonNullable<ScheduleLayer['restrictions']>[number]) {
  const days = r.days.map((d) => d[0]!.toUpperCase() + d.slice(1)).join(', ');
  return `${days}, ${r.from} to ${r.to}`;
}

/** What non-admins see instead of the editor. */
export function LayersSummary({ schedule }: { schedule: Schedule }) {
  if (schedule.layers.length === 0) {
    return <EmptyState>This schedule has no layers yet, so nobody is on call from it.</EmptyState>;
  }
  const zone = schedule.timeZone;
  return (
    <ul className="grid max-w-[760px] gap-2">
      {schedule.layers.map((layer) => (
        <li
          key={layer.name}
          className="grid gap-2 rounded-md border border-line bg-surface p-3.5 sm:flex sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <div className="font-semibold">{layer.name}</div>
            <p className="text-sm text-ink-2">
              Rotates {layer.rotation} at{' '}
              <span className="mono">
                {layer.handoffTime} {zoneAbbr(toZone(layer.start, zone))}
              </span>
              , starting {formatDate(layer.start, zone)}
            </p>
            {layer.restrictions?.map((r) => (
              <p key={restrictionText(r)} className="text-xs text-ink-3">
                Only {restrictionText(r)}
              </p>
            ))}
          </div>
          <AvatarStack users={layer.participants} />
        </li>
      ))}
    </ul>
  );
}
