import { CalendarClock, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useMe, useOrgId, useOrgOnCall, useRole } from '@/api/hooks';
import type { OnCall, OrgOnCall } from '@/api/types';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { OverrideDialog } from '@/features/schedules/OverrideDialog';
import { formatTime, formatWeekdayTime, toZone, viewerZone, zoneAbbr } from '@/lib/time';

/** "Fri 09:00 IST (your time) · 09:00 IST schedule time" */
function bothZones(iso: string, scheduleZone: string) {
  const mine = toZone(iso);
  const theirs = toZone(iso, scheduleZone);
  const scheduleTime = mine.hasSame(theirs, 'day')
    ? formatTime(iso, scheduleZone)
    : `${formatWeekdayTime(iso, scheduleZone)} ${zoneAbbr(theirs)}`;
  return `${formatWeekdayTime(iso)} ${zoneAbbr(mine)} (your time) · ${scheduleTime} schedule time`;
}

function Now({ onCall, zone }: { onCall: OnCall; zone: string }) {
  if (!onCall.user) {
    return (
      <p className="flex items-center gap-2 font-medium text-brand-ink">
        Nobody is on call right now.
      </p>
    );
  }
  return (
    <div className="flex items-start gap-3">
      <Avatar user={onCall.user} size="lg" decorative />
      <div className="min-w-0">
        <div className="font-semibold">
          {onCall.user.name}
          {onCall.source === 'override' && (
            <span className="ml-2 rounded-sm bg-info-soft px-1.5 py-px text-xs font-medium text-info">
              Override
            </span>
          )}
        </div>
        {onCall.shiftEnd && (
          <p className="text-sm text-ink-2">until {bothZones(onCall.shiftEnd, zone)}</p>
        )}
      </div>
    </div>
  );
}

function OnCallCard({
  entry,
  isMine,
  takeShift,
}: {
  entry: OrgOnCall;
  isMine: boolean;
  takeShift: React.ReactNode;
}) {
  const orgId = useOrgId();
  const { schedule, now, next } = entry;
  const zoneDt = toZone(new Date().toISOString(), schedule.timeZone);
  return (
    <li
      className={cn(
        'grid content-start gap-3 rounded-md border bg-surface p-4',
        isMine ? 'border-brand shadow-[inset_3px_0_0_var(--brand)]' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">
            <Link
              to={`/orgs/${orgId}/schedules/${schedule.id}`}
              className="text-ink no-underline hover:underline"
            >
              {schedule.name}
            </Link>
          </h2>
          <p className="mono truncate text-xs text-ink-3">
            {schedule.timeZone} · {zoneAbbr(zoneDt)}
          </p>
        </div>
        {isMine && (
          <span className="shrink-0 rounded-sm bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink">
            You're on call
          </span>
        )}
      </div>

      <div className="grid gap-1.5">
        <h3 className="label-caps">Now</h3>
        <Now onCall={now} zone={schedule.timeZone} />
      </div>

      <div className="grid gap-1.5 border-t border-line-2 pt-3">
        <h3 className="label-caps">Next</h3>
        {next.user ? (
          <div className="flex items-start gap-2">
            <Avatar user={next.user} decorative />
            <div className="min-w-0">
              <div className="font-medium">{next.user.name}</div>
              {next.shiftStart && (
                <p className="text-sm text-ink-2">
                  from {bothZones(next.shiftStart, schedule.timeZone)}
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-ink-3">Nobody is scheduled next.</p>
        )}
      </div>

      <div className="flex justify-end">{takeShift}</div>
    </li>
  );
}

function LoadingCards() {
  return (
    <ul
      role="status"
      aria-label="Loading who's on call"
      className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 3 }, (_, i) => (
        <li key={i} className="grid gap-3 rounded-md border border-line bg-surface p-4">
          <Skeleton className="h-4 w-1/2" />
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-3 w-2/3" />
        </li>
      ))}
    </ul>
  );
}

export default function OnCallPage() {
  const orgId = useOrgId();
  const { can } = useRole();
  const { data: me } = useMe();
  const query = useOrgOnCall();
  const [taking, setTaking] = useState<OrgOnCall | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const canTake = can('responder');
  const { refetch, data } = query;

  // The socket only reports configuration changes, so refresh when the next handoff passes.
  useEffect(() => {
    const ends = (data ?? []).flatMap((e) => (e.now.shiftEnd ? [Date.parse(e.now.shiftEnd)] : []));
    if (ends.length === 0) return;
    const wait = Math.max(1000, Math.min(...ends) - Date.now() + 1000);
    // setTimeout overflows past about 24.8 days, and no handoff needs that precision.
    if (wait > 2_000_000_000) return;
    const timer = setTimeout(() => void refetch(), wait);
    return () => clearTimeout(timer);
  }, [data, refetch]);

  const zone = viewerZone();

  return (
    <>
      <PageHeader
        title="On call now"
        description={`Who gets paged for each schedule. Times are shown in your zone, ${zoneAbbr(toZone(new Date().toISOString(), zone))}, and the schedule's.`}
      />
      {query.isPending && <LoadingCards />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {data?.length === 0 && (
        <EmptyState
          action={
            can('admin') ? (
              <Button asChild variant="primary">
                <Link to={`/orgs/${orgId}/schedules`}>
                  <CalendarClock aria-hidden />
                  Set up a schedule
                </Link>
              </Button>
            ) : undefined
          }
        >
          No schedules yet. A schedule decides who gets paged and when.
        </EmptyState>
      )}
      {!!data?.length && (
        <ul aria-label="Schedules" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.map((entry) => (
            <OnCallCard
              key={entry.schedule.id}
              entry={entry}
              isMine={!!me && entry.now.user?.id === me.id}
              takeShift={
                canTake ? (
                  <Button
                    icon={<Plus />}
                    aria-label={`Take a shift on ${entry.schedule.name}`}
                    onClick={() => {
                      setTaking(entry);
                      setDialogOpen(true);
                    }}
                  >
                    Take a shift
                  </Button>
                ) : (
                  <Tooltip content="Taking a shift needs the responder role.">
                    <span tabIndex={0}>
                      <Button
                        icon={<Plus />}
                        disabled
                        aria-label={`Take a shift on ${entry.schedule.name}`}
                      >
                        Take a shift
                      </Button>
                    </span>
                  </Tooltip>
                )
              }
            />
          ))}
        </ul>
      )}
      {taking && (
        <OverrideDialog
          schedule={taking.schedule}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          defaults={{
            // Covers the rest of the current shift, the usual reason to take one.
            start: new Date().toISOString(),
            end: taking.now.shiftEnd,
          }}
        />
      )}
    </>
  );
}
