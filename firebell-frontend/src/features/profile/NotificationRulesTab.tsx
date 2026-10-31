import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Controller,
  useFieldArray,
  useForm,
  type Control,
  type UseFormRegister,
} from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useNotificationRules, useUpdateNotificationRules } from '@/api/hooks';
import { channelSchema, severitySchema } from '@/api/schemas';
import type { Channel, NotificationRule, Severity } from '@/api/types';
import { ProblemPanel } from '@/components/ProblemPanel';
import { SectionPanel } from '@/components/SectionPanel';
import { SEVERITY_DESCRIPTIONS, SeverityBadge } from '@/components/SeverityBadge';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Select } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { PanelSkeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';

const SEVERITIES: Severity[] = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'push', label: 'Push' },
  { value: 'slack', label: 'Slack' },
  { value: 'email', label: 'Email' },
];

/** The contract has no defaults endpoint; see docs/contract-drift.md. */
const DEFAULT_RULES: NotificationRule[] = [
  {
    severity: 'SEV1',
    steps: [
      { channel: 'push', delayMinutes: 0 },
      { channel: 'slack', delayMinutes: 0 },
      { channel: 'email', delayMinutes: 2 },
    ],
  },
  {
    severity: 'SEV2',
    steps: [
      { channel: 'push', delayMinutes: 0 },
      { channel: 'email', delayMinutes: 5 },
    ],
  },
  { severity: 'SEV3', steps: [{ channel: 'slack', delayMinutes: 0 }] },
  { severity: 'SEV4', steps: [{ channel: 'email', delayMinutes: 0 }] },
];

const schema = z.object({
  rules: z.array(
    z.object({
      severity: severitySchema,
      steps: z.array(
        z.object({
          channel: channelSchema,
          delayMinutes: z
            .number('Enter the minutes to wait.')
            .int('Use whole minutes.')
            .min(0, 'Use 0 or more minutes.')
            .max(1440, 'Use 1440 minutes or fewer.'),
        }),
      ),
    }),
  ),
});
type Values = z.infer<typeof schema>;

/** One row per severity, in order, whatever the server returned. */
function complete(rules: NotificationRule[]): NotificationRule[] {
  return SEVERITIES.map(
    (severity) => rules.find((r) => r.severity === severity) ?? { severity, steps: [] },
  );
}

function SeverityRow({
  index,
  severity,
  control,
  register,
  errors,
}: {
  index: number;
  severity: Severity;
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors: { delayMinutes?: { message?: string } }[] | undefined;
}) {
  const steps = useFieldArray({ control, name: `rules.${index}.steps` });
  return (
    <li className="grid gap-3 px-4 py-3 sm:grid-cols-[140px_minmax(0,1fr)]">
      <div className="grid content-start justify-items-start gap-1">
        <SeverityBadge severity={severity} />
        <span className="text-xs text-ink-3">{SEVERITY_DESCRIPTIONS[severity]}</span>
      </div>
      <div className="grid min-w-0 gap-2">
        {steps.fields.length === 0 && (
          <p className="text-sm text-ink-2">
            {severity === 'SEV1' || severity === 'SEV2'
              ? `You won't be notified about ${severity} incidents.`
              : 'No notifications.'}
          </p>
        )}
        <ol aria-label={`${severity} steps`} className="grid gap-2 empty:hidden">
          {steps.fields.map((step, i) => {
            const label = `${severity} step ${i + 1}`;
            const error = errors?.[i]?.delayMinutes?.message;
            return (
              <li key={step.id} className="grid gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Controller
                    control={control}
                    name={`rules.${index}.steps.${i}.channel`}
                    render={({ field }) => (
                      <Select
                        aria-label={`${label} channel`}
                        value={field.value}
                        onValueChange={field.onChange}
                        options={CHANNELS}
                        className="w-[104px]"
                      />
                    )}
                  />
                  <label className="flex items-center gap-1.5 text-sm text-ink-2">
                    <span>after</span>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={1440}
                      aria-label={`${label} delay in minutes`}
                      aria-invalid={error ? true : undefined}
                      className="mono w-[72px] text-right"
                      {...register(`rules.${index}.steps.${i}.delayMinutes`, {
                        valueAsNumber: true,
                      })}
                    />
                    <span>min</span>
                  </label>
                  <Button
                    variant="ghost"
                    size="icon-compact"
                    aria-label={`Remove ${label}`}
                    onClick={() => steps.remove(i)}
                  >
                    <X />
                  </Button>
                </div>
                {error && <FormError>{error}</FormError>}
              </li>
            );
          })}
        </ol>
        <Button
          size="compact"
          variant="ghost"
          className="justify-self-start"
          icon={<Plus />}
          aria-label={`Add step to ${severity}`}
          onClick={() => {
            const last = steps.fields[steps.fields.length - 1];
            steps.append({ channel: 'email', delayMinutes: last ? last.delayMinutes + 5 : 0 });
          }}
        >
          Add step
        </Button>
      </div>
    </li>
  );
}

export function NotificationRulesTab() {
  const rules = useNotificationRules();
  const update = useUpdateNotificationRules();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { rules: complete([]) },
  });

  const loaded = rules.data;
  useEffect(() => {
    if (loaded) form.reset({ rules: complete(loaded) });
  }, [loaded, form]);

  if (rules.isPending) return <PanelSkeleton lines={6} />;
  if (rules.isError)
    return <ProblemPanel error={rules.error} onRetry={() => void rules.refetch()} />;

  const fieldErrors = form.formState.errors.rules;
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setError(undefined);
        update.mutate(values.rules, {
          onSuccess: () => toast.success('Notification rules saved'),
          onError: (e) => setError(problemMessage(e)),
        });
      })}
    >
      <SectionPanel
        title="Notification rules"
        description="When you're paged, each step fires after its delay until someone acknowledges."
        flush
        footer={
          <>
            {error && (
              <div className="mr-auto">
                <FormError>{error}</FormError>
              </div>
            )}
            <Button
              variant="ghost"
              icon={<RotateCcw />}
              className="mr-auto"
              onClick={() =>
                form.reset({ rules: structuredClone(DEFAULT_RULES) }, { keepDefaultValues: true })
              }
            >
              Reset to defaults
            </Button>
            <Button type="submit" variant="primary" loading={update.isPending}>
              Save rules
            </Button>
          </>
        }
      >
        <ul className="grid divide-y divide-line-2">
          {SEVERITIES.map((severity, index) => (
            <SeverityRow
              key={severity}
              index={index}
              severity={severity}
              control={form.control}
              register={form.register}
              errors={
                fieldErrors?.[index]?.steps as { delayMinutes?: { message?: string } }[] | undefined
              }
            />
          ))}
        </ul>
      </SectionPanel>
    </form>
  );
}
