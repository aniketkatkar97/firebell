import { zodResolver } from '@hookform/resolvers/zod';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateOverride, useMe, useMembers, useRole } from '@/api/hooks';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Segmented } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { applyProblem } from '@/lib/forms';
import {
  formatDateTime,
  isoToLocalInput,
  localInputToIso,
  toZone,
  viewerZone,
  zoneAbbr,
} from '@/lib/time';

const schema = z
  .object({
    userId: z.string().min(1, 'Choose a person.'),
    start: z.string().min(1, 'Enter a start time.'),
    end: z.string().min(1, 'Enter an end time.'),
  })
  .refine((v) => !v.start || !v.end || v.end > v.start, {
    path: ['end'],
    message: 'End must be after start.',
  });
type Values = z.infer<typeof schema>;
type ZoneChoice = 'mine' | 'schedule';

/** The same instant on the other clock, so nobody has to do the arithmetic. */
function otherClock(local: string, from: string, to: string, label: string) {
  if (!local) return undefined;
  const iso = localInputToIso(local, from);
  if (!iso) return undefined;
  const dt = toZone(iso, to);
  return `${dt.toFormat('ccc, LLL d, HH:mm')} ${zoneAbbr(dt)} ${label}`;
}

export function OverrideDialog({
  schedule,
  open,
  onOpenChange,
  defaults,
  zone: initialZone = 'mine',
}: {
  schedule: { id: string; name: string; timeZone: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** ISO instants. Without them the form starts at the next half hour, for 8 hours. */
  defaults?: { start?: string; end?: string };
  zone?: ZoneChoice;
}) {
  const { can } = useRole();
  const { data: me } = useMe();
  const members = useMembers();
  const create = useCreateOverride(schedule.id);
  const isAdmin = can('admin');
  const [zone, setZone] = useState<ZoneChoice>(initialZone);
  const [formError, setFormError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { userId: '', start: '', end: '' },
  });
  const errors = form.formState.errors;

  const mine = viewerZone();
  const inputZone = zone === 'mine' ? mine : schedule.timeZone;
  const otherZone = zone === 'mine' ? schedule.timeZone : mine;
  const otherLabel = zone === 'mine' ? 'schedule time' : 'your time';
  const startDefault = defaults?.start;
  const endDefault = defaults?.end;
  const myId = me?.id ?? '';

  useEffect(() => {
    if (!open) return;
    const next = initialZone === 'mine' ? mine : schedule.timeZone;
    const now = DateTime.utc();
    const nextHalf = now
      .startOf('hour')
      .plus({ minutes: now.minute < 30 ? 30 : 60 })
      .toISO()!;
    const start = startDefault ?? nextHalf;
    const end = endDefault ?? DateTime.fromISO(start, { zone: 'utc' }).plus({ hours: 8 }).toISO()!;
    setZone(initialZone);
    setFormError(undefined);
    form.reset({
      userId: myId,
      start: isoToLocalInput(start, next),
      end: isoToLocalInput(end, next),
    });
    // Only when the dialog opens: later prop changes must not wipe what's been typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const switchZone = (choice: ZoneChoice) => {
    const target = choice === 'mine' ? mine : schedule.timeZone;
    const { start, end } = form.getValues();
    if (start) form.setValue('start', isoToLocalInput(localInputToIso(start, inputZone), target));
    if (end) form.setValue('end', isoToLocalInput(localInputToIso(end, inputZone), target));
    setZone(choice);
  };

  const options = (members.data ?? []).map((m) => ({
    value: m.user.id,
    label: m.user.name,
    icon: <Avatar user={m.user} size="sm" decorative />,
  }));
  if (me && !options.some((o) => o.value === me.id)) {
    options.push({
      value: me.id,
      label: me.name,
      icon: <Avatar user={me} size="sm" decorative />,
    });
  }
  const abbrOf = (z: string) => zoneAbbr(DateTime.now().setZone(z));
  const startValue = form.watch('start');
  const endValue = form.watch('end');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Add override"
        description={`Puts someone on call for ${schedule.name} in place of the rotation.`}
      >
        <form
          className="grid gap-3"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            setFormError(undefined);
            const start = localInputToIso(values.start, inputZone);
            const end = localInputToIso(values.end, inputZone);
            create.mutate(
              { userId: values.userId, start, end },
              {
                onSuccess: () => {
                  const who = options.find((o) => o.value === values.userId)?.label ?? 'Someone';
                  toast.success(
                    `${who} is on call for ${schedule.name} from ${formatDateTime(start)} to ${formatDateTime(end)}`,
                  );
                  onOpenChange(false);
                },
                onError: (e) =>
                  setFormError(
                    applyProblem(e, form.setError, ['userId', 'start', 'end']) ?? undefined,
                  ),
              },
            );
          })}
        >
          <Controller
            control={form.control}
            name="userId"
            render={({ field }) => (
              <Field
                label="Person"
                error={errors.userId?.message}
                helper={isAdmin ? undefined : 'Responders can only choose themselves.'}
              >
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  disabled={!isAdmin}
                  placeholder="Choose a person"
                  searchPlaceholder="Search people"
                  options={options}
                />
              </Field>
            )}
          />
          <div className="grid gap-1">
            <span className="text-sm font-medium">Times are in</span>
            <Segmented<ZoneChoice>
              aria-label="Time zone for these times"
              className="flex"
              value={zone}
              onChange={switchZone}
              options={[
                { value: 'mine', label: `My time zone (${abbrOf(mine)})` },
                { value: 'schedule', label: `Schedule (${abbrOf(schedule.timeZone)})` },
              ]}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Start"
              error={errors.start?.message}
              helper={otherClock(startValue, inputZone, otherZone, otherLabel)}
            >
              <Input type="datetime-local" {...form.register('start')} />
            </Field>
            <Field
              label="End"
              error={errors.end?.message}
              helper={otherClock(endValue, inputZone, otherZone, otherLabel)}
            >
              <Input type="datetime-local" {...form.register('end')} />
            </Field>
          </div>
          {formError && <FormError>{formError}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Add override
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
