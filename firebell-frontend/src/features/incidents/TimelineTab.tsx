import {
  ArrowUp,
  Bell,
  BellOff,
  Check,
  CircleCheck,
  FileText,
  Globe,
  Layers,
  MessageSquare,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { useOrgId, useTimeline } from '@/api/hooks';
import type { Channel, Incident, TimelineEvent } from '@/api/types';
import { ProblemPanel } from '@/components/ProblemPanel';
import {
  Timeline,
  TimelineItem,
  TimelineNote,
  TimelineSub,
  TimelineText,
  type TimelineTone,
} from '@/components/Timeline';
import { Button } from '@/components/ui/button';
import { TimelineSkeleton } from '@/components/ui/skeleton';
import { formatClock, formatFullTimestamp } from '@/lib/time';
import { Link } from 'react-router';
import { Composer, type ComposerHandle } from './Composer';
import { buildTimelineRows, type TimelineRow } from './timelineModel';
import { type Ref } from 'react';

const CHANNEL_LABEL: Record<Channel, string> = { push: 'Push', slack: 'Slack', email: 'Email' };

function actorName(actor: TimelineEvent['actor']) {
  if (actor.type === 'system') return 'Firebell';
  return actor.name;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

type Rendered = {
  icon: ReactNode;
  tone: TimelineTone;
  text: ReactNode;
  sub?: ReactNode;
  note?: string;
};

function renderEvent(event: TimelineEvent, orgId: string): Rendered {
  const actor = actorName(event.actor);
  const d = event.data;
  switch (event.type) {
    case 'incident.triggered':
      return {
        icon: <TriangleAlert />,
        tone: 'red',
        text: (
          <>
            <b>Incident triggered</b> by {actor}
          </>
        ),
        sub: d.summary ? `${str(d.severity)} · “${str(d.summary)}”` : str(d.severity),
      };
    case 'incident.acknowledged':
      return {
        icon: <Check />,
        tone: 'ok',
        text: (
          <>
            <b>{actor}</b> acknowledged
          </>
        ),
      };
    case 'incident.unacknowledged':
      return {
        icon: <Undo2 />,
        tone: 'warn',
        text: (
          <>
            <b>{actor}</b> unacknowledged. Escalation restarted.
          </>
        ),
      };
    case 'incident.resolved':
      return {
        icon: <CircleCheck />,
        tone: 'ok',
        text: (
          <>
            <b>{actor}</b> resolved this incident
          </>
        ),
        note: d.resolution ? str(d.resolution) : undefined,
      };
    case 'incident.reopened':
      return {
        icon: <RotateCcw />,
        tone: 'red',
        text: (
          <>
            <b>{actor}</b> reopened this incident
          </>
        ),
      };
    case 'incident.escalated':
      return {
        icon: <ArrowUp />,
        tone: 'warn',
        text: (
          <>
            <b>Escalated to level {String(d.level)}</b>
            {d.reason ? `: ${str(d.reason)}` : ''}
          </>
        ),
        sub: d.target ? `Paging ${str(d.target)}` : undefined,
      };
    case 'escalation.exhausted':
      return {
        icon: <BellOff />,
        tone: 'red',
        text: (
          <>
            <b>Escalation exhausted</b>: every level was paged and no one acknowledged
          </>
        ),
      };
    case 'incident.severity_changed':
      return {
        icon: <SlidersHorizontal />,
        tone: 'neutral',
        text: (
          <>
            <b>{actor}</b> changed severity from {str(d.from)} to {str(d.to)}
          </>
        ),
      };
    case 'incident.assigned':
      return {
        icon: <UserRound />,
        tone: 'neutral',
        text: d.userName ? (
          <>
            <b>{actor}</b> assigned this to {str(d.userName)}
          </>
        ) : (
          <>
            <b>{actor}</b> removed the assignee
          </>
        ),
      };
    case 'responder.added':
      return {
        icon: <UserPlus />,
        tone: 'neutral',
        text: (
          <>
            <b>{actor}</b> added {str(d.userName)} as a responder
          </>
        ),
        note: d.message ? str(d.message) : undefined,
      };
    case 'note.added':
      return {
        icon: <MessageSquare />,
        tone: 'neutral',
        text: (
          <>
            <b>{actor}</b> added a note
          </>
        ),
        note: str(d.body),
      };
    case 'status_update.posted':
      return {
        icon: <Globe />,
        tone: 'neutral',
        text: (
          <>
            <b>{actor}</b> posted a public update: {str(d.phase)}
          </>
        ),
        note: str(d.message),
      };
    case 'postmortem.created':
      return {
        icon: <FileText />,
        tone: 'neutral',
        text: (
          <>
            <b>Postmortem draft created</b>{' '}
            {d.postmortemId ? (
              <Link
                className="relative underline"
                to={`/orgs/${orgId}/postmortems/${str(d.postmortemId)}`}
              >
                Open it
              </Link>
            ) : null}
          </>
        ),
      };
    default:
      return {
        icon: <Bell />,
        tone: 'neutral',
        text: <b>{event.type}</b>,
      };
  }
}

function PagedSub({ events }: { events: TimelineEvent[] }) {
  const parts = [...events].reverse().map((e) => {
    const channel = CHANNEL_LABEL[e.data.channel as Channel] ?? str(e.data.channel);
    const failed = e.type === 'notification.failed' || e.data.status === 'failed';
    if (failed) return `${channel}: failed${e.data.error ? ` (${str(e.data.error)})` : ''}`;
    return `${channel}: ${str(e.data.status) || 'sent'}`;
  });
  return <TimelineSub>{parts.join(' · ')}</TimelineSub>;
}

function Row({ row, orgId }: { row: TimelineRow; orgId: string }) {
  const at = row.kind === 'event' ? row.event.at : row.at;
  const shared = {
    time: formatClock(at),
    dateTime: at,
    title: `${formatFullTimestamp(at).local}\n${formatFullTimestamp(at).utc}`,
  };
  if (row.kind === 'paged') {
    const anyFailed = row.events.some(
      (e) => e.type === 'notification.failed' || e.data.status === 'failed',
    );
    return (
      <TimelineItem {...shared} icon={<Bell />} tone={anyFailed ? 'warn' : 'ok'}>
        <TimelineText>
          <b>Paged {row.userName}</b>
          {row.target ? ` (${row.target})` : ''}
        </TimelineText>
        <PagedSub events={row.events} />
      </TimelineItem>
    );
  }
  if (row.kind === 'grouped') {
    return (
      <TimelineItem {...shared} icon={<Layers />}>
        <TimelineText>
          <b>
            +{row.count} more {row.count === 1 ? 'alert' : 'alerts'} grouped
          </b>{' '}
          from {row.source}
        </TimelineText>
        <TimelineSub>
          {row.fingerprint && (
            <>
              Fingerprint <span className="mono">{row.fingerprint}</span> ·{' '}
            </>
          )}
          no new pages sent
        </TimelineSub>
      </TimelineItem>
    );
  }
  const r = renderEvent(row.event, orgId);
  return (
    <TimelineItem {...shared} icon={r.icon} tone={r.tone}>
      <TimelineText>{r.text}</TimelineText>
      {r.sub && <TimelineSub>{r.sub}</TimelineSub>}
      {r.note && <TimelineNote markdown={r.note} />}
    </TimelineItem>
  );
}

export function TimelineTab({
  incident,
  composerRef,
  canRespond,
}: {
  incident: Incident;
  composerRef: Ref<ComposerHandle>;
  canRespond: boolean;
}) {
  const orgId = useOrgId();
  const timeline = useTimeline(incident.id);
  const rows = useMemo(
    () => buildTimelineRows(timeline.data?.pages.flatMap((p) => p.data) ?? []),
    [timeline.data],
  );
  return (
    <>
      {canRespond && <Composer ref={composerRef} incident={incident} />}
      {timeline.isPending && <TimelineSkeleton />}
      {timeline.isError && (
        <div className="p-3.5">
          <ProblemPanel error={timeline.error} onRetry={() => void timeline.refetch()} />
        </div>
      )}
      {timeline.data && (
        <>
          <h2 className="sr-only">Timeline</h2>
          <Timeline>
            {rows.map((row) => (
              <Row key={row.key} row={row} orgId={orgId} />
            ))}
          </Timeline>
          {timeline.hasNextPage && (
            <div className="flex justify-center px-3.5 pb-3.5">
              <Button
                size="compact"
                loading={timeline.isFetchingNextPage}
                onClick={() => void timeline.fetchNextPage()}
              >
                Load older events
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
