import { Plus, Trash2 } from 'lucide-react';
import { DateTime } from 'luxon';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  useDeleteOverride,
  useDeleteSchedule,
  useMe,
  useOrgId,
  useRole,
  useSchedule,
  useScheduleOnCall,
} from '@/api/hooks';
import type { Schedule } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { FormError } from '@/components/ui/field';
import { Tooltip } from '@/components/ui/menu';
import { PanelSkeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';
import { formatDateTime, formatWeekdayTime, toZone, viewerZone, zoneAbbr } from '@/lib/time';
import { LayersEditor, LayersSummary } from './LayersEditor';
import { OverrideDialog } from './OverrideDialog';
import { ScheduleTimeline, useTimelineParams } from './ScheduleTimeline';

type Override = Schedule['overrides'][number];

function SectionTitle({ children, actions }: { children: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-md font-semibold">{children}</h2>
      {actions}
    </div>
  );
}

function OnCallSummary({ schedule }: { schedule: Schedule }) {
  const onCall = useScheduleOnCall(schedule.id);
  const now = onCall.data;
  if (!now) return <span className="text-ink-3">Checking who's on call…</span>;
  if (!now.user) return <span className="font-medium text-brand-ink">Nobody is on call now.</span>;
  const end = now.shiftEnd;
  return (
    <span>
      On call now: <b className="font-semibold text-ink">{now.user.name}</b>
      {end && (
        <>
          {' '}
          (until {formatWeekdayTime(end)} {zoneAbbr(toZone(end))}
          {viewerZone() !== schedule.timeZone && (
            <>
              {' · '}
              {formatWeekdayTime(end, schedule.timeZone)} {zoneAbbr(toZone(end, schedule.timeZone))}{' '}
              schedule time
            </>
          )}
          )
        </>
      )}
    </span>
  );
}

function OverridesList({ schedule, onAdd }: { schedule: Schedule; onAdd?: () => void }) {
  const { can } = useRole();
  const { data: me } = useMe();
  const remove = useDeleteOverride(schedule.id);
  const [target, setTarget] = useState<Override | null>(null);
  const isAdmin = can('admin');
  const canRespond = can('responder');
  const myId = me?.id;
  const zone = schedule.timeZone;

  const columns = useMemo((): Column<Override>[] => {
    const both = (iso: string) => (
      <span className="grid">
        <span className="mono text-sm text-ink">{formatDateTime(iso)}</span>
        {viewerZone() !== zone && (
          <span className="mono text-xs text-ink-3">{formatDateTime(iso, zone)}</span>
        )}
      </span>
    );
    return [
      {
        id: 'person',
        header: 'Person',
        primary: true,
        cell: (o) => <PersonLabel user={o.user} />,
      },
      { id: 'start', header: 'Start', cell: (o) => both(o.start) },
      { id: 'end', header: 'End', cell: (o) => both(o.end) },
      { id: 'by', header: 'Created by', cell: (o) => o.createdBy.name },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        width: '64px',
        hideOnCard: !canRespond,
        cell: (o) =>
          isAdmin || o.createdBy.id === myId ? (
            <Button
              variant="ghost"
              size="icon-compact"
              icon={<Trash2 />}
              aria-label={`Delete override for ${o.user.name}`}
              onClick={() => setTarget(o)}
            />
          ) : null,
      },
    ];
  }, [zone, isAdmin, canRespond, myId]);

  const sorted = useMemo(
    () => [...schedule.overrides].sort((a, b) => a.start.localeCompare(b.start)),
    [schedule.overrides],
  );

  return (
    <section aria-label="Overrides">
      <SectionTitle>Overrides</SectionTitle>
      {sorted.length === 0 ? (
        <EmptyState
          action={
            onAdd && (
              <Button variant="primary" icon={<Plus />} onClick={onAdd}>
                Add override
              </Button>
            )
          }
        >
          No overrides. An override puts someone on call in place of the rotation.
        </EmptyState>
      ) : (
        <DataTable ariaLabel="Overrides" columns={columns} data={sorted} getRowId={(o) => o.id} />
      )}
      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={`Delete the override for ${target?.user.name ?? ''}?`}
        description={
          target
            ? `From ${formatDateTime(target.start)} to ${formatDateTime(target.end)}. The rotation takes over again for that time.`
            : undefined
        }
        confirmLabel="Delete override"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!target) return;
          remove.mutate(target.id, {
            onSuccess: () => {
              toast.success(`Override for ${target.user.name} deleted`);
              setTarget(null);
            },
            onError: (e) => {
              toast.error(problemMessage(e));
              setTarget(null);
            },
          });
        }}
      />
    </section>
  );
}

function DangerZone({ schedule }: { schedule: Schedule }) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const remove = useDeleteSchedule();
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-label="Danger zone"
      className="grid max-w-[760px] gap-2 rounded-md border border-line bg-surface p-3.5"
    >
      <h2 className="font-semibold text-brand-ink">Danger zone</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[56ch] text-sm text-ink-2">
          Deleting removes this schedule and its overrides. It can't be undone, and policies that
          page this schedule must move off it first.
        </p>
        <Button variant="destructive" icon={<Trash2 />} onClick={() => setOpen(true)}>
          Delete schedule
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) remove.reset();
        }}
        title={`Delete ${schedule.name}?`}
        description="This can't be undone."
        confirmLabel="Delete schedule"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(schedule.id, {
            onSuccess: () => {
              toast.success(`${schedule.name} deleted`);
              void navigate(`/orgs/${orgId}/schedules`);
            },
          })
        }
      >
        {remove.isError && <FormError>{problemMessage(remove.error)}</FormError>}
      </ConfirmDialog>
    </section>
  );
}

function Detail({ schedule }: { schedule: Schedule }) {
  const orgId = useOrgId();
  const { can } = useRole();
  const view = useTimelineParams(schedule.timeZone);
  const [dialog, setDialog] = useState<{ start?: string; end?: string } | null>(null);
  const [open, setOpen] = useState(false);
  const canRespond = can('responder');
  const isAdmin = can('admin');
  const zoneNow = zoneAbbr(DateTime.now().setZone(schedule.timeZone));

  const openDialog = (defaults: { start?: string; end?: string }) => {
    setDialog(defaults);
    setOpen(true);
  };

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        breadcrumb={
          <Link to={`/orgs/${orgId}/schedules`} className="text-ink-3 no-underline hover:underline">
            Schedules
          </Link>
        }
        title={schedule.name}
        description={
          <span className="grid gap-0.5">
            <span className="mono text-sm text-ink-3">
              {schedule.timeZone} · {zoneNow}
            </span>
            <OnCallSummary schedule={schedule} />
          </span>
        }
        actions={
          canRespond ? (
            <Button variant="primary" icon={<Plus />} onClick={() => openDialog({})}>
              Add override
            </Button>
          ) : (
            <Tooltip content="Adding an override needs the responder role.">
              <span tabIndex={0}>
                <Button variant="primary" icon={<Plus />} disabled>
                  Add override
                </Button>
              </span>
            </Tooltip>
          )
        }
      />

      <ScheduleTimeline schedule={schedule} canCreate={canRespond} onCreateOverride={openDialog} />

      <OverridesList schedule={schedule} onAdd={canRespond ? () => openDialog({}) : undefined} />

      <section aria-label="Layers">
        <SectionTitle>Layers</SectionTitle>
        {isAdmin ? <LayersEditor schedule={schedule} /> : <LayersSummary schedule={schedule} />}
      </section>

      {isAdmin && <DangerZone schedule={schedule} />}

      <OverrideDialog
        schedule={schedule}
        open={open}
        onOpenChange={setOpen}
        defaults={dialog ?? undefined}
        zone={view.zoneChoice}
      />
    </div>
  );
}

export default function ScheduleDetailPage() {
  const { id = '' } = useParams();
  const query = useSchedule(id);
  if (query.isPending) {
    return (
      <div className="grid gap-4">
        <PanelSkeleton lines={2} />
        <PanelSkeleton lines={6} />
      </div>
    );
  }
  if (query.isError) {
    return <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <Detail schedule={query.data} />;
}
