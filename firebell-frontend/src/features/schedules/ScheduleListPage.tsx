import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateSchedule, useOrgId, useOrgOnCall, useRole, useSchedules } from '@/api/hooks';
import type { OnCall, Schedule } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/menu';
import { TableSkeleton } from '@/components/ui/skeleton';
import { applyProblem } from '@/lib/forms';
import { allTimeZones, formatWeekdayTime, viewerZone } from '@/lib/time';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  timeZone: z.string().min(1, 'Choose a time zone.'),
});
type Values = z.infer<typeof schema>;

function NewScheduleDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const create = useCreateSchedule();
  const [error, setError] = useState<string>();
  const zones = useMemo(() => allTimeZones().map((z) => ({ value: z, label: z })), []);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: '', timeZone: viewerZone() },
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
        title="New schedule"
        description="Name it and choose its zone. You'll add the rotation next."
      >
        <form
          noValidate
          className="grid gap-3"
          onSubmit={form.handleSubmit((values) => {
            setError(undefined);
            create.mutate(
              { ...values, layers: [] },
              {
                onSuccess: (schedule) => {
                  toast.success(`${schedule.name} created`);
                  onOpenChange(false);
                  form.reset();
                  void navigate(`/orgs/${orgId}/schedules/${schedule.id}`);
                },
                onError: (e) =>
                  setError(applyProblem(e, form.setError, ['name', 'timeZone']) ?? undefined),
              },
            );
          })}
        >
          <Field label="Name" error={errors.name?.message}>
            <Input autoFocus {...form.register('name')} />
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
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OnCallCell({ onCall }: { onCall: OnCall | undefined }) {
  if (!onCall) return <span className="text-ink-3">…</span>;
  if (!onCall.user) return <span className="font-medium text-brand-ink">Nobody</span>;
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2">
      <PersonLabel user={onCall.user} />
      {onCall.shiftEnd && (
        <span className="mono text-xs text-ink-3">until {formatWeekdayTime(onCall.shiftEnd)}</span>
      )}
    </span>
  );
}

export default function ScheduleListPage() {
  const orgId = useOrgId();
  const { can } = useRole();
  const query = useSchedules();
  const onCall = useOrgOnCall();
  const [creating, setCreating] = useState(false);
  const isAdmin = can('admin');

  const nowById = useMemo(
    () => new Map(onCall.data?.map((e) => [e.schedule.id, e.now])),
    [onCall.data],
  );
  const columns = useMemo(
    (): Column<Schedule>[] => [
      { id: 'name', header: 'Name', primary: true, cell: (s) => s.name },
      {
        id: 'zone',
        header: 'Time zone',
        cell: (s) => <span className="mono text-sm">{s.timeZone}</span>,
      },
      {
        id: 'oncall',
        header: 'On call now',
        cell: (s) => <OnCallCell onCall={nowById.get(s.id)} />,
      },
    ],
    [nowById],
  );

  const action = isAdmin ? (
    <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
      New schedule
    </Button>
  ) : (
    <Tooltip content="Creating a schedule needs the admin role.">
      <span tabIndex={0}>
        <Button variant="primary" icon={<Plus />} disabled>
          New schedule
        </Button>
      </span>
    </Tooltip>
  );

  return (
    <>
      <PageHeader title="Schedules" actions={action} />
      {query.isPending && <TableSkeleton label="Loading schedules" rows={4} />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState action={action}>
          No schedules yet. A schedule decides who gets paged and when.
        </EmptyState>
      )}
      {!!query.data?.length && (
        <DataTable
          ariaLabel="Schedules"
          columns={columns}
          data={query.data}
          getRowId={(s) => s.id}
          getRowHref={(s) => `/orgs/${orgId}/schedules/${s.id}`}
        />
      )}
      <NewScheduleDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
