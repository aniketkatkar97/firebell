import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useCreateService,
  useOrgId,
  usePolicies,
  useRole,
  useServices,
  useTeams,
} from '@/api/hooks';
import { severitySchema } from '@/api/schemas';
import type { Service } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { RelativeTime } from '@/components/RelativeTime';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Select } from '@/components/ui/form-controls';
import { Input, Textarea } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/menu';
import { TableSkeleton } from '@/components/ui/skeleton';
import { applyProblem } from '@/lib/forms';
import { plural } from '@/lib/format';
import { SEVERITY_OPTIONS } from './ServiceSettingsTab';

const NONE = 'none';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  description: z.string(),
  teamId: z.string(),
  escalationPolicyId: z.string(),
  defaultSeverity: severitySchema,
});
type Values = z.infer<typeof schema>;

function NewServiceDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const teams = useTeams();
  const policies = usePolicies();
  const create = useCreateService();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: {
      name: '',
      description: '',
      teamId: NONE,
      escalationPolicyId: NONE,
      defaultSeverity: 'SEV3',
    },
  });
  const errors = form.formState.errors;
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
      <DialogContent
        title="New service"
        description="A service is something that can have incidents. You'll add its integrations next."
        className="max-w-[560px]"
      >
        <form
          noValidate
          className="grid gap-3"
          onSubmit={form.handleSubmit((values) => {
            setError(undefined);
            create.mutate(
              {
                name: values.name,
                description: values.description || undefined,
                teamId: values.teamId === NONE ? null : values.teamId,
                escalationPolicyId:
                  values.escalationPolicyId === NONE ? null : values.escalationPolicyId,
                defaultSeverity: values.defaultSeverity,
              },
              {
                onSuccess: (service) => {
                  toast.success(`${service.name} created`);
                  onOpenChange(false);
                  form.reset();
                  void navigate(`/orgs/${orgId}/services/${service.id}?tab=integrations`);
                },
                onError: (e) =>
                  setError(
                    applyProblem(e, form.setError, [
                      'name',
                      'description',
                      'teamId',
                      'escalationPolicyId',
                      'defaultSeverity',
                    ]) ?? undefined,
                  ),
              },
            );
          })}
        >
          <Field label="Name" error={errors.name?.message}>
            <Input autoFocus {...form.register('name')} />
          </Field>
          <Field label="Description">
            <Textarea rows={2} {...form.register('description')} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="teamId"
              render={({ field }) => (
                <Field label="Team">
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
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
                <Field label="Escalation policy">
                  <Combobox
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      { value: NONE, label: 'No policy' },
                      ...(policies.data ?? []).map((p) => ({ value: p.id, label: p.name })),
                    ]}
                  />
                </Field>
              )}
            />
          </div>
          <Controller
            control={form.control}
            name="defaultSeverity"
            render={({ field }) => (
              <Field label="Default severity">
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={SEVERITY_OPTIONS}
                />
              </Field>
            )}
          />
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create service
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OpenCount({ count }: { count: number }) {
  if (count === 0) return <span className="mono text-ink-3">0</span>;
  return (
    <span
      aria-label={plural(count, 'open incident')}
      className="mono inline-grid h-5 min-w-5 place-items-center rounded-full bg-brand-soft px-1.5 text-xs font-semibold text-brand-ink"
    >
      {count}
    </span>
  );
}

export default function ServiceListPage() {
  const orgId = useOrgId();
  const { can } = useRole();
  const query = useServices();
  const [creating, setCreating] = useState(false);

  const columns = useMemo(
    (): Column<Service>[] => [
      { id: 'name', header: 'Name', primary: true, cell: (s) => s.name },
      {
        id: 'team',
        header: 'Team',
        cell: (s) => s.team?.name ?? <span className="text-ink-3">None</span>,
      },
      {
        id: 'policy',
        header: 'Escalation policy',
        cell: (s) =>
          s.escalationPolicy?.name ?? <span className="font-medium text-brand-ink">None</span>,
      },
      {
        id: 'open',
        header: 'Open incidents',
        align: 'right',
        width: '130px',
        cell: (s) => <OpenCount count={s.openIncidentCount} />,
      },
      {
        id: 'last',
        header: 'Last alert',
        align: 'right',
        width: '120px',
        cell: (s) =>
          s.lastAlertAt ? (
            <RelativeTime iso={s.lastAlertAt} className="relative z-[1]" />
          ) : (
            <span className="text-ink-3">Never</span>
          ),
      },
    ],
    [],
  );

  const action = can('admin') ? (
    <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
      New service
    </Button>
  ) : (
    <Tooltip content="Creating a service needs the admin role.">
      <span tabIndex={0}>
        <Button variant="primary" icon={<Plus />} disabled>
          New service
        </Button>
      </span>
    </Tooltip>
  );

  return (
    <>
      <PageHeader title="Services" actions={action} />
      {query.isPending && <TableSkeleton label="Loading services" rows={4} />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState action={action}>
          No services yet. A service is anything that can have incidents, like an API or a database.
        </EmptyState>
      )}
      {!!query.data?.length && (
        <DataTable
          ariaLabel="Services"
          columns={columns}
          data={query.data}
          getRowId={(s) => s.id}
          getRowHref={(s) => `/orgs/${orgId}/services/${s.id}`}
        />
      )}
      <NewServiceDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
