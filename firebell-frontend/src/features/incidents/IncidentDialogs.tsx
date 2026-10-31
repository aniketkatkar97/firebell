import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useBulkAcknowledge,
  useCreateIncident,
  useIntegrations,
  useOrgId,
  useSendTestAlert,
  useServices,
} from '@/api/hooks';
import { severitySchema } from '@/api/schemas';
import type { IncidentSummary, Severity } from '@/api/types';
import { SEVERITY_DESCRIPTIONS, SeverityBadge } from '@/components/SeverityBadge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Segmented } from '@/components/ui/form-controls';
import { Input, Textarea } from '@/components/ui/input';
import { applyProblem, problemMessage } from '@/lib/forms';
import { incidentNumber, plural } from '@/lib/format';

const schema = z.object({
  title: z.string().trim().min(1, 'Enter a title.'),
  serviceId: z.string().min(1, 'Choose a service.'),
  severity: severitySchema,
  description: z.string().optional(),
});
type Values = z.infer<typeof schema>;

const SEVERITIES: Severity[] = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

export function NewIncidentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const services = useServices();
  const create = useCreateIncident();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { title: '', serviceId: '', severity: 'SEV3', description: '' },
  });
  const errors = form.formState.errors;
  const severity = form.watch('severity');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          form.reset();
          setError(undefined);
        }
      }}
    >
      <DialogContent title="New incident" className="max-w-[560px]">
        <form
          className="grid gap-3"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            setError(undefined);
            create.mutate(values, {
              onSuccess: (incident) => {
                onOpenChange(false);
                form.reset();
                void navigate(`/orgs/${orgId}/incidents/${incident.id}`);
              },
              onError: (e) =>
                setError(
                  applyProblem(e, form.setError, ['title', 'serviceId', 'severity']) ?? undefined,
                ),
            });
          })}
        >
          <Field label="Title" error={errors.title?.message}>
            <Input autoFocus {...form.register('title')} />
          </Field>
          <Controller
            control={form.control}
            name="serviceId"
            render={({ field }) => (
              <Field label="Service" error={errors.serviceId?.message}>
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Choose a service"
                  options={(services.data ?? []).map((s) => ({
                    value: s.id,
                    label: s.name,
                    hint: s.team?.name,
                  }))}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="severity"
            render={({ field }) => (
              <div className="grid gap-1">
                <span id="new-incident-severity" className="text-sm font-medium">
                  Severity
                </span>
                <Segmented
                  aria-label="Severity"
                  className="flex"
                  value={field.value}
                  onChange={field.onChange}
                  options={SEVERITIES.map((s) => ({
                    value: s,
                    label: s,
                    description: SEVERITY_DESCRIPTIONS[s],
                  }))}
                />
                <p className="flex items-center gap-2 text-xs text-ink-3">
                  <SeverityBadge severity={severity} /> {SEVERITY_DESCRIPTIONS[severity]}
                </p>
              </div>
            )}
          />
          <Field label="Description" helper="Markdown supported.">
            <Textarea rows={4} {...form.register('description')} />
          </Field>
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create incident
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TestAlertDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrgId();
  const services = useServices();
  const [serviceId, setServiceId] = useState<string>();
  const integrations = useIntegrations(serviceId, open);
  const send = useSendTestAlert();
  const integration = integrations.data?.[0];

  useEffect(() => {
    if (open && !serviceId) setServiceId(services.data?.[0]?.id);
  }, [open, serviceId, services.data]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Send a test alert"
        description="It goes through the real pipeline and opens a SEV4 incident."
      >
        <Field label="Service">
          <Combobox
            value={serviceId}
            onChange={setServiceId}
            options={(services.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        {serviceId && integrations.data && !integration && (
          <p className="text-sm text-ink-2">
            This service has no integration yet.{' '}
            <Link
              className="text-brand-ink underline"
              to={`/orgs/${orgId}/services/${serviceId}?tab=integrations`}
            >
              Add an integration
            </Link>
          </p>
        )}
        {integration && (
          <p className="text-sm text-ink-2">
            Sends through <b className="font-semibold">{integration.name}</b>.
          </p>
        )}
        {integrations.isError && <FormError>{problemMessage(integrations.error)}</FormError>}
        <DialogFooter>
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            disabled={!integration}
            loading={send.isPending}
            onClick={() =>
              send.mutate(integration!.id, {
                onSuccess: () => {
                  toast.success('Test alert sent');
                  onOpenChange(false);
                },
                onError: (e) => toast.error(problemMessage(e)),
              })
            }
          >
            Send test alert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Confirms the count, then shows any per-row failures. */
export function BulkAckDialog({
  incidents,
  open,
  onOpenChange,
  onDone,
}: {
  incidents: IncidentSummary[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const bulk = useBulkAcknowledge();
  const failures =
    bulk.data?.results
      .filter((r) => !r.ok)
      .map((r) => {
        const incident = incidents.find((i) => i.id === r.id);
        return {
          id: r.id,
          label: incident ? incidentNumber(incident.number) : r.id,
          reason: r.problem?.detail ?? r.problem?.title ?? 'Failed',
        };
      }) ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) bulk.reset();
      }}
    >
      <DialogContent
        title={`Acknowledge ${plural(incidents.length, 'incident')}?`}
        description="Escalation stops for these incidents, and you're assigned where nobody is."
      >
        {failures.length > 0 && (
          <div className="grid gap-1" role="alert">
            <p className="font-medium text-brand-ink">
              {plural(failures.length, 'incident')} could not be acknowledged:
            </p>
            <ul className="grid gap-0.5 text-sm text-ink-2">
              {failures.map((f) => (
                <li key={f.id}>
                  <span className="mono">{f.label}</span>: {f.reason}
                </li>
              ))}
            </ul>
          </div>
        )}
        {bulk.isError && <FormError>{problemMessage(bulk.error)}</FormError>}
        <DialogFooter>
          <DialogClose asChild>
            <Button>{failures.length ? 'Close' : 'Cancel'}</Button>
          </DialogClose>
          {failures.length === 0 && (
            <Button
              variant="primary"
              loading={bulk.isPending}
              onClick={() =>
                bulk.mutate(
                  incidents.map((i) => i.id),
                  {
                    onSuccess: ({ results }) => {
                      const ok = results.filter((r) => r.ok).length;
                      if (ok) toast.success(`${plural(ok, 'incident')} acknowledged`);
                      if (ok === results.length) {
                        onOpenChange(false);
                        bulk.reset();
                      }
                      onDone();
                    },
                  },
                )
              }
            >
              Acknowledge
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
