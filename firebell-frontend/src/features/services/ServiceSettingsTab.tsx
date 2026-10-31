import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2, X } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useDeleteService,
  useOrgId,
  usePolicies,
  useRole,
  useTeams,
  useUpdateService,
} from '@/api/hooks';
import { isProblem } from '@/api/problem';
import { severitySchema } from '@/api/schemas';
import type { Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Select, Switch } from '@/components/ui/form-controls';
import { fieldStyles, Input, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { applyProblem, problemMessage } from '@/lib/forms';

const NONE = 'none';
const ACK_ERROR = 'Use 1 to 1440 minutes.';

export const SEVERITY_OPTIONS = (['SEV1', 'SEV2', 'SEV3', 'SEV4'] as const).map((s) => ({
  value: s,
  label: s,
}));

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name.'),
    description: z.string(),
    teamId: z.string(),
    escalationPolicyId: z.string(),
    defaultSeverity: severitySchema,
    autoResolve: z.boolean(),
    ackTimeoutOn: z.boolean(),
    ackTimeoutMinutes: z.number().optional(),
    groupingLabels: z.array(z.string()),
    slackChannelId: z.string(),
  })
  .superRefine((v, ctx) => {
    if (!v.ackTimeoutOn) return;
    const n = v.ackTimeoutMinutes;
    if (n === undefined || !Number.isInteger(n) || n < 1 || n > 1440) {
      ctx.addIssue({ code: 'custom', path: ['ackTimeoutMinutes'], message: ACK_ERROR });
    }
  });
type Values = z.infer<typeof schema>;

function toValues(s: Service): Values {
  return {
    name: s.name,
    description: s.description ?? '',
    teamId: s.team?.id ?? NONE,
    escalationPolicyId: s.escalationPolicy?.id ?? NONE,
    defaultSeverity: s.defaultSeverity,
    autoResolve: s.autoResolve,
    ackTimeoutOn: s.ackTimeoutMinutes !== null,
    ackTimeoutMinutes: s.ackTimeoutMinutes ?? 30,
    groupingLabels: s.groupingLabels,
    slackChannelId: s.slackChannelId ?? '',
  };
}

/** Enter or comma adds a tag, Backspace in the empty input removes the last. */
function TagInput({
  value,
  onChange,
  disabled,
  id,
  placeholder,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const commit = () => {
    const tag = draft.trim();
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div
      className={cn(
        fieldStyles,
        'flex min-h-8 flex-wrap items-center gap-1 px-1 py-0.5 focus-within:border-brand focus-within:bg-surface',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="mono inline-flex h-6 items-center gap-1 rounded-xs bg-surface px-1.5 text-xs text-ink"
        >
          {tag}
          {!disabled && (
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="-mr-1 grid size-5 place-items-center rounded-xs text-ink-3 hover:text-ink"
            >
              <X className="size-3" aria-hidden />
            </button>
          )}
        </span>
      ))}
      <input
        id={id}
        value={draft}
        disabled={disabled}
        placeholder={value.length ? undefined : placeholder}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={commit}
        className="h-6 min-w-[100px] flex-1 bg-transparent px-1 text-base outline-none"
      />
    </div>
  );
}

function DeleteService({ service }: { service: Service }) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const remove = useDeleteService();
  const [open, setOpen] = useState(false);
  const problem = remove.error && isProblem(remove.error) ? remove.error.problem : null;
  const blocked = problem?.type === 'has-open-incidents' ? problem : null;
  const count = service.openIncidentCount;
  return (
    <section
      aria-label="Danger zone"
      className="grid gap-2 rounded-md border border-line bg-surface p-3.5"
    >
      <h2 className="font-semibold text-brand-ink">Danger zone</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[54ch] text-sm text-ink-2">
          Deleting removes this service and revokes its integrations. It can't be undone.
          {count > 0 && ` It has ${plural(count, 'open incident')}, which must be resolved first.`}
        </p>
        <Button variant="destructive" icon={<Trash2 />} onClick={() => setOpen(true)}>
          Delete service
        </Button>
      </div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) remove.reset();
        }}
      >
        <DialogContent
          title={blocked ? blocked.title : `Delete ${service.name}?`}
          description={blocked ? undefined : "Its integrations stop working. This can't be undone."}
        >
          {blocked && (
            <p role="alert" className="text-ink-2">
              {blocked.detail}
            </p>
          )}
          {remove.isError && !blocked && <FormError>{problemMessage(remove.error)}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>{blocked ? 'Close' : 'Cancel'}</Button>
            </DialogClose>
            {blocked ? (
              <Button asChild variant="primary">
                <Link
                  className="no-underline"
                  to={`/orgs/${orgId}/incidents?serviceId=${service.id}`}
                >
                  View open incidents
                </Link>
              </Button>
            ) : (
              <Button
                variant="destructive"
                loading={remove.isPending}
                onClick={() =>
                  remove.mutate(service.id, {
                    onSuccess: () => {
                      toast.success(`${service.name} deleted`);
                      void navigate(`/orgs/${orgId}/services`);
                    },
                  })
                }
              >
                Delete service
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function ServiceSettingsTab({ service }: { service: Service }) {
  const { can } = useRole();
  const isAdmin = can('admin');
  const teams = useTeams();
  const policies = usePolicies();
  const update = useUpdateService(service.id);
  const [formError, setFormError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: toValues(service),
  });
  const errors = form.formState.errors;
  const ackOn = form.watch('ackTimeoutOn');

  useEffect(() => {
    if (!form.formState.isDirty) form.reset(toValues(service));
  }, [service, form]);

  return (
    <div className="grid max-w-[760px] gap-4">
      {!isAdmin && (
        <p className="rounded-sm bg-info-soft px-3 py-2 text-sm text-ink">
          Read only. Changing a service needs the admin role.
        </p>
      )}
      <form
        noValidate
        className="grid gap-3 rounded-md border border-line bg-surface p-3.5"
        onSubmit={form.handleSubmit((values) => {
          setFormError(undefined);
          update.mutate(
            {
              name: values.name,
              description: values.description,
              teamId: values.teamId === NONE ? null : values.teamId,
              escalationPolicyId:
                values.escalationPolicyId === NONE ? null : values.escalationPolicyId,
              defaultSeverity: values.defaultSeverity,
              autoResolve: values.autoResolve,
              ackTimeoutMinutes: values.ackTimeoutOn ? (values.ackTimeoutMinutes ?? null) : null,
              groupingLabels: values.groupingLabels,
              slackChannelId: values.slackChannelId.trim() || null,
            },
            {
              onSuccess: (saved) => {
                toast.success(`${saved.name} saved`);
                form.reset(toValues(saved));
              },
              onError: (e) =>
                setFormError(
                  applyProblem(e, form.setError, [
                    'name',
                    'description',
                    'teamId',
                    'escalationPolicyId',
                    'defaultSeverity',
                    'ackTimeoutMinutes',
                    'groupingLabels',
                    'slackChannelId',
                  ]) ?? undefined,
                ),
            },
          );
        })}
      >
        <Field label="Name" error={errors.name?.message}>
          <Input disabled={!isAdmin} {...form.register('name')} />
        </Field>
        <Field label="Description" error={errors.description?.message}>
          <Textarea rows={2} disabled={!isAdmin} {...form.register('description')} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="teamId"
            render={({ field }) => (
              <Field label="Team" error={errors.teamId?.message}>
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  disabled={!isAdmin}
                  options={[
                    { value: NONE, label: 'No team' },
                    ...(teams.data ?? []).map((t) => ({ value: t.id, label: t.name })),
                  ]}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="escalationPolicyId"
            render={({ field }) => (
              <Field
                label="Escalation policy"
                error={errors.escalationPolicyId?.message}
                helper={field.value === NONE ? 'Nobody gets paged without a policy.' : undefined}
              >
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  disabled={!isAdmin}
                  options={[
                    { value: NONE, label: 'No policy' },
                    ...(policies.data ?? []).map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="defaultSeverity"
            render={({ field }) => (
              <Field label="Default severity" error={errors.defaultSeverity?.message}>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={!isAdmin}
                  options={SEVERITY_OPTIONS}
                />
              </Field>
            )}
          />
          <Field
            label="Slack channel ID"
            error={errors.slackChannelId?.message}
            helper="Starts with C, for example C0123ABCD."
          >
            <Input className="mono" disabled={!isAdmin} {...form.register('slackChannelId')} />
          </Field>
        </div>
        <Controller
          control={form.control}
          name="autoResolve"
          render={({ field }) => (
            <label className="flex items-start gap-3">
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={!isAdmin}
                aria-describedby="auto-resolve-help"
              />
              <span className="grid">
                <span className="text-sm font-medium">Auto-resolve</span>
                <span id="auto-resolve-help" className="text-xs text-ink-3">
                  Resolve an incident when all of its alerts have resolved.
                </span>
              </span>
            </label>
          )}
        />
        <div className="grid gap-2">
          <Controller
            control={form.control}
            name="ackTimeoutOn"
            render={({ field }) => (
              <label className="flex items-start gap-3">
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={!isAdmin}
                  aria-describedby="ack-timeout-help"
                />
                <span className="grid">
                  <span className="text-sm font-medium">Ack timeout</span>
                  <span id="ack-timeout-help" className="text-xs text-ink-3">
                    Return an acknowledged incident to triggered if nobody resolves it in time.
                  </span>
                </span>
              </label>
            )}
          />
          {ackOn && (
            <Field
              label="Minutes"
              error={errors.ackTimeoutMinutes?.message}
              className="w-[120px] pl-12 box-content"
            >
              <Input
                type="number"
                min={1}
                max={1440}
                className="mono text-right"
                disabled={!isAdmin}
                {...form.register('ackTimeoutMinutes', { valueAsNumber: true })}
              />
            </Field>
          )}
        </div>
        <Controller
          control={form.control}
          name="groupingLabels"
          render={({ field }) => (
            <Field
              label="Grouping labels"
              error={errors.groupingLabels?.message}
              helper="Alerts with the same values for these labels join one incident. Press Enter to add a label."
            >
              <TagInput
                value={field.value}
                onChange={field.onChange}
                disabled={!isAdmin}
                placeholder="alertname"
              />
            </Field>
          )}
        />
        {formError && <FormError>{formError}</FormError>}
        {isAdmin && (
          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              disabled={!form.formState.isDirty}
              loading={update.isPending}
            >
              Save changes
            </Button>
          </div>
        )}
      </form>
      {isAdmin && <DeleteService service={service} />}
    </div>
  );
}
