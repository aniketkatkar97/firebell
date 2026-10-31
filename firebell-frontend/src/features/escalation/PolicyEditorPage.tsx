import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Plus, Trash2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useCreatePolicy,
  useDeletePolicy,
  useMembers,
  useOrgId,
  usePolicy,
  useRole,
  useSavePolicy,
  useSchedules,
  useTeams,
  type PolicyInput,
} from '@/api/hooks';
import type { EscalationPolicy } from '@/api/types';
import { Avatar } from '@/components/Avatar';
import { PageHeader } from '@/components/PageHeader';
import { NoPermissionPanel, ProblemPanel } from '@/components/ProblemPanel';
import { SortableList } from '@/components/SortableList';
import { Button } from '@/components/ui/button';
import { OptionList, type ComboOption } from '@/components/ui/combobox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Select } from '@/components/ui/form-controls';
import { fieldStyles, Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from '@/components/ui/menu';
import { PanelSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { applyProblem, problemMessage } from '@/lib/forms';
import { previewSentence } from './previewSentence';

const MAX_LEVELS = 10;
const DELAY_ERROR = 'Use 1 to 1440 minutes.';

const targetSchema = z.object({
  type: z.enum(['user', 'schedule', 'team']),
  id: z.string(),
  name: z.string(),
});
const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  repeat: z.enum(['0', '1', '2', '3']),
  levels: z
    .array(
      z.object({
        delayMinutes: z
          .number({ error: DELAY_ERROR })
          .int(DELAY_ERROR)
          .min(1, DELAY_ERROR)
          .max(1440, DELAY_ERROR),
        targets: z.array(targetSchema).min(1, 'Add at least one target.'),
      }),
    )
    .min(1, 'Add at least one level.')
    .max(MAX_LEVELS, `Use at most ${MAX_LEVELS} levels.`),
});
type Values = z.infer<typeof schema>;
type Target = z.infer<typeof targetSchema>;

function toValues(policy: EscalationPolicy): Values {
  return {
    name: policy.name,
    repeat: String(policy.repeat) as Values['repeat'],
    levels: policy.levels.map((l) => ({
      delayMinutes: l.delayMinutes,
      targets: l.targets.map((t) => ({ type: t.type, id: t.id, name: t.name })),
    })),
  };
}

function toInput(values: Values): PolicyInput {
  return {
    name: values.name,
    repeat: Number(values.repeat) as PolicyInput['repeat'],
    levels: values.levels.map((l) => ({
      delayMinutes: l.delayMinutes,
      targets: l.targets.map((t) => ({ type: t.type, id: t.id })),
    })),
  };
}

const NEW_POLICY: Values = {
  name: '',
  repeat: '0',
  levels: [{ delayMinutes: 5, targets: [] }],
};

function TargetIcon({ target }: { target: Target }) {
  if (target.type === 'user') return <Avatar user={target} size="sm" decorative />;
  const Icon = target.type === 'team' ? Users : CalendarClock;
  return <Icon aria-hidden className="size-3.5 text-ink-3" />;
}

function useTargetOptions(): (ComboOption & { target: Target })[] {
  const schedules = useSchedules();
  const members = useMembers();
  const teams = useTeams();
  return useMemo(
    () => [
      ...(schedules.data ?? []).map((s) => {
        const target: Target = { type: 'schedule', id: s.id, name: s.name };
        return {
          value: `schedule:${s.id}`,
          label: s.name,
          group: 'Schedules',
          icon: <TargetIcon target={target} />,
          target,
        };
      }),
      ...(members.data ?? []).map((m) => {
        const target: Target = { type: 'user', id: m.user.id, name: m.user.name };
        const icon = <Avatar user={m.user} size="sm" decorative />;
        return {
          value: `user:${m.user.id}`,
          label: m.user.name,
          group: 'Users',
          icon,
          target,
        };
      }),
      ...(teams.data ?? []).map((t) => {
        const target: Target = { type: 'team', id: t.id, name: t.name };
        return {
          value: `team:${t.id}`,
          label: t.name,
          group: 'Teams',
          icon: <TargetIcon target={target} />,
          target,
        };
      }),
    ],
    [schedules.data, members.data, teams.data],
  );
}

function TargetPicker({
  value,
  onChange,
  readOnly,
  levelLabel,
  invalid,
}: {
  value: Target[];
  onChange: (targets: Target[]) => void;
  readOnly: boolean;
  levelLabel: string;
  invalid?: boolean;
}) {
  const options = useTargetOptions();
  const [open, setOpen] = useState(false);
  const keyOf = (t: Target) => `${t.type}:${t.id}`;
  const selected = value.map(keyOf);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {value.map((t) => (
        <span
          key={keyOf(t)}
          className="inline-flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-sm border border-line bg-surface-2 pr-0.5 pl-2 text-sm"
        >
          {options.find((o) => o.value === keyOf(t))?.icon ?? <TargetIcon target={t} />}
          <span className="truncate">{t.name}</span>
          {readOnly ? (
            <span className="w-1" />
          ) : (
            <button
              type="button"
              aria-label={`Remove ${t.name} from ${levelLabel}`}
              onClick={() => onChange(value.filter((x) => keyOf(x) !== keyOf(t)))}
              className="grid size-6 place-items-center rounded-xs text-ink-3 hover:bg-surface hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </span>
      ))}
      {!readOnly && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              role="combobox"
              aria-expanded={open}
              aria-label={`Add target to ${levelLabel}`}
              aria-invalid={invalid || undefined}
              className={cn(
                fieldStyles,
                'inline-flex h-7 w-auto items-center gap-1 border-dashed bg-transparent px-2 text-sm text-ink-2',
              )}
            >
              <Plus className="size-3.5" aria-hidden />
              Add target
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-[280px] p-1">
            <OptionList
              options={options}
              selected={selected}
              placeholder="Search schedules, people, teams"
              onToggle={(v) => {
                const option = options.find((o) => o.value === v);
                if (!option) return;
                onChange(
                  selected.includes(v)
                    ? value.filter((t) => keyOf(t) !== v)
                    : [...value, option.target],
                );
              }}
            />
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

function PolicyForm({
  initial,
  policy,
  readOnly,
  saving,
  onSubmit,
  footer,
  submitLabel,
}: {
  initial: Values;
  policy?: EscalationPolicy;
  readOnly: boolean;
  saving: boolean;
  onSubmit: (values: Values, setError: (e: unknown) => void) => void;
  footer?: ReactNode;
  submitLabel: string;
}) {
  const [formError, setFormError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: initial,
  });
  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: 'levels',
    keyName: 'key',
  });
  const errors = form.formState.errors;
  const levelsError = errors.levels?.root?.message ?? errors.levels?.message;
  const watched = form.watch();
  const repeat = Number(watched.repeat);
  const isDirty = form.formState.isDirty;

  // `initial` only changes when the saved policy does, thanks to query structural sharing.
  useEffect(() => {
    form.reset(initial);
  }, [initial, form]);

  const preview = previewSentence({
    repeat,
    levels: (watched.levels ?? []).map((l) => ({
      delayMinutes: l.delayMinutes,
      targets: l.targets ?? [],
    })),
  });

  return (
    <form
      noValidate
      className="grid max-w-[760px] gap-4"
      onSubmit={form.handleSubmit((values) => {
        setFormError(undefined);
        const fields = ['name', 'repeat', 'levels'];
        values.levels.forEach((_, i) => {
          fields.push(`levels.${i}.delayMinutes`, `levels.${i}.targets`);
        });
        onSubmit(values, (e) => setFormError(applyProblem(e, form.setError, fields) ?? undefined));
      })}
    >
      {readOnly && (
        <p className="rounded-sm bg-info-soft px-3 py-2 text-sm text-ink">
          Read only. Editing a policy needs the admin role.
        </p>
      )}
      <div className="grid gap-3 rounded-md border border-line bg-surface p-3.5 sm:grid-cols-[minmax(0,1fr)_200px]">
        <Field label="Policy name" error={errors.name?.message}>
          <Input disabled={readOnly} {...form.register('name')} />
        </Field>
        <Controller
          control={form.control}
          name="repeat"
          render={({ field }) => (
            <Field label="Repeat">
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={readOnly}
                options={[
                  { value: '0', label: "Don't repeat" },
                  { value: '1', label: '1 time' },
                  { value: '2', label: '2 times' },
                  { value: '3', label: '3 times' },
                ]}
              />
            </Field>
          )}
        />
      </div>

      <SortableList
        aria-label="Escalation levels"
        items={fields}
        getId={(f) => f.key}
        getLabel={(_, i) => `level ${i + 1}`}
        onMove={move}
        disabled={readOnly}
      >
        {(_, i, handle) => {
          const levelError = errors.levels?.[i];
          const isLast = i === fields.length - 1;
          const delayError = levelError?.delayMinutes?.message;
          const targetsError = levelError?.targets?.root?.message ?? levelError?.targets?.message;
          const levelLabel = `level ${i + 1}`;
          // After the last level with no repeat, nothing follows, so the wait has no effect.
          const showWait = !isLast || repeat > 0 || !!delayError;
          return (
            <div
              data-testid={`level-${i + 1}`}
              className="flex items-start gap-2 rounded-md border border-line bg-surface p-3"
            >
              {handle}
              <div className="grid min-w-0 flex-1 gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                  <span className="flex h-7 items-center gap-2 font-semibold">
                    <span className="mono grid size-[22px] place-items-center rounded-full bg-surface-2 text-xs text-ink-2">
                      {i + 1}
                    </span>
                    Level {i + 1}
                  </span>
                  <span className="text-sm text-ink-3">notify</span>
                  <Controller
                    control={form.control}
                    name={`levels.${i}.targets`}
                    render={({ field: targets }) => (
                      <TargetPicker
                        value={targets.value}
                        onChange={targets.onChange}
                        readOnly={readOnly}
                        levelLabel={levelLabel}
                        invalid={!!targetsError}
                      />
                    )}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                  {showWait ? (
                    <>
                      <span>then wait</span>
                      <Input
                        type="number"
                        min={1}
                        max={1440}
                        inputMode="numeric"
                        disabled={readOnly}
                        aria-label={`Minutes to wait after ${levelLabel}`}
                        aria-invalid={delayError ? true : undefined}
                        className="mono h-7 w-[72px] text-right"
                        {...form.register(`levels.${i}.delayMinutes`, { valueAsNumber: true })}
                      />
                      <span>minutes{isLast ? ', then repeat' : ''}</span>
                    </>
                  ) : (
                    <span>then stop</span>
                  )}
                </div>
                {delayError && <FormError>{delayError}</FormError>}
                {targetsError && <FormError>{targetsError}</FormError>}
              </div>
              {!readOnly &&
                (fields.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="icon-compact"
                    icon={<Trash2 />}
                    aria-label={`Remove ${levelLabel}`}
                    onClick={() => remove(i)}
                  />
                ) : (
                  <Tooltip content="A policy needs at least one level.">
                    <span tabIndex={0}>
                      <Button
                        variant="ghost"
                        size="icon-compact"
                        icon={<Trash2 />}
                        disabled
                        aria-label={`Remove ${levelLabel}`}
                      />
                    </span>
                  </Tooltip>
                ))}
            </div>
          );
        }}
      </SortableList>
      {levelsError && <FormError>{levelsError}</FormError>}

      {!readOnly && (
        <div>
          {fields.length < MAX_LEVELS ? (
            <Button icon={<Plus />} onClick={() => append({ delayMinutes: 5, targets: [] })}>
              Add level
            </Button>
          ) : (
            <Tooltip content={`A policy can have at most ${MAX_LEVELS} levels.`}>
              <span tabIndex={0}>
                <Button icon={<Plus />} disabled>
                  Add level
                </Button>
              </span>
            </Tooltip>
          )}
        </div>
      )}

      <section
        aria-label="Preview"
        className="grid gap-1 rounded-md border border-line bg-sunken p-3.5"
      >
        <h2 className="label-caps text-ink-2">In plain words</h2>
        <p data-testid="policy-preview" aria-live="polite" className="text-ink">
          {preview}
        </p>
      </section>

      {policy && (
        <p className="text-sm text-ink-2">
          {policy.services.length === 0 ? (
            'No services use this policy yet.'
          ) : (
            <>
              Used by{' '}
              <b className="font-semibold text-ink">
                {policy.services.map((s) => s.name).join(', ')}
              </b>
            </>
          )}
        </p>
      )}

      {formError && <FormError>{formError}</FormError>}
      {!readOnly && (
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={policy && !isDirty} loading={saving}>
            {submitLabel}
          </Button>
        </div>
      )}
      {footer}
    </form>
  );
}

function DangerZone({ policy }: { policy: EscalationPolicy }) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const remove = useDeletePolicy();
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-label="Danger zone"
      className="grid max-w-[760px] gap-2 rounded-md border border-line bg-surface p-3.5"
    >
      <h2 className="font-semibold text-brand-ink">Danger zone</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[56ch] text-sm text-ink-2">
          Deleting a policy can't be undone. Services using it must move to another policy first.
        </p>
        <Button variant="destructive" icon={<Trash2 />} onClick={() => setOpen(true)}>
          Delete policy
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) remove.reset();
        }}
        title={`Delete ${policy.name}?`}
        description="This can't be undone."
        confirmLabel="Delete policy"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(policy.id, {
            onSuccess: () => {
              toast.success(`${policy.name} deleted`);
              void navigate(`/orgs/${orgId}/escalation-policies`);
            },
          })
        }
      >
        {remove.isError && <FormError>{problemMessage(remove.error)}</FormError>}
      </ConfirmDialog>
    </section>
  );
}

function Breadcrumb() {
  const orgId = useOrgId();
  return (
    <Link
      to={`/orgs/${orgId}/escalation-policies`}
      className="text-ink-3 no-underline hover:underline"
    >
      Escalation policies
    </Link>
  );
}

function NewPolicy() {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const { can } = useRole();
  const create = useCreatePolicy();
  if (!can('admin')) {
    return <NoPermissionPanel detail="Creating a policy needs the admin role." />;
  }
  return (
    <>
      <PageHeader breadcrumb={<Breadcrumb />} title="New escalation policy" />
      <PolicyForm
        initial={NEW_POLICY}
        readOnly={false}
        saving={create.isPending}
        submitLabel="Create policy"
        onSubmit={(values, setError) =>
          create.mutate(toInput(values), {
            onSuccess: (created) => {
              toast.success(`${created.name} created`);
              void navigate(`/orgs/${orgId}/escalation-policies/${created.id}`, { replace: true });
            },
            onError: setError,
          })
        }
      />
    </>
  );
}

function ExistingPolicy({ id }: { id: string }) {
  const { can } = useRole();
  const query = usePolicy(id);
  const save = useSavePolicy(id);
  const isAdmin = can('admin');
  const initial = useMemo(() => (query.data ? toValues(query.data) : null), [query.data]);

  if (query.isPending) return <PanelSkeleton lines={8} />;
  if (query.isError) {
    return <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />;
  }
  return (
    <>
      <PageHeader breadcrumb={<Breadcrumb />} title={query.data.name} />
      <div className="grid gap-6">
        <PolicyForm
          initial={initial!}
          policy={query.data}
          readOnly={!isAdmin}
          saving={save.isPending}
          submitLabel="Save policy"
          onSubmit={(values, setError) =>
            save.mutate(toInput(values), {
              onSuccess: (saved) => toast.success(`${saved.name} saved`),
              onError: setError,
            })
          }
        />
        {isAdmin && <DangerZone policy={query.data} />}
      </div>
    </>
  );
}

export default function PolicyEditorPage() {
  const { id = '' } = useParams();
  return id === 'new' ? <NewPolicy /> : <ExistingPolicy key={id} id={id} />;
}
