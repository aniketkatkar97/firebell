import { Globe, UserPlus } from 'lucide-react';
import { type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import {
  useCreatePostmortem,
  useIncidentActions,
  useMe,
  useMembers,
  useOrgId,
  usePostmortem,
} from '@/api/hooks';
import type { Incident, Severity } from '@/api/types';
import { AvatarStack } from '@/components/Avatar';
import { CopyButton } from '@/components/CopyButton';
import { Countdown } from '@/components/RelativeTime';
import { SeverityBadge } from '@/components/SeverityBadge';
import { COMPONENT_STATUS_LABEL } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/menu';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { problemMessage } from '@/lib/forms';
import { formatDate, formatTimeSeconds, secondsUntil } from '@/lib/time';
import { useNow } from '@/lib/useNow';

export const SEVERITIES: Severity[] = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

export function Panel({
  title,
  children,
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-md border border-line bg-surface', className)}>
      <h2 className="label-caps px-3.5 pt-3 pb-2">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-3">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2 text-ink">{children}</dd>
    </>
  );
}

function useUpdate(incident: Incident) {
  const actions = useIncidentActions(incident.id);
  return (patch: Parameters<typeof actions.update>[0], success: string) =>
    actions
      .update(patch, incident.version)
      .then(() => toast.success(success))
      .catch((e: unknown) => toast.error(problemMessage(e)));
}

export function SeverityMenu({ incident, children }: { incident: Incident; children: ReactNode }) {
  const update = useUpdate(incident);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={incident.severity}
          onValueChange={(v) =>
            void update({ severity: v as Severity }, `Severity changed to ${v}`)
          }
        >
          {SEVERITIES.map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              <SeverityBadge severity={s} />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DetailsPanel({
  incident,
  canRespond,
  onAddResponder,
  className,
}: {
  incident: Incident;
  canRespond: boolean;
  onAddResponder: () => void;
  className?: string;
}) {
  const orgId = useOrgId();
  const { data: me } = useMe();
  const members = useMembers();
  const update = useUpdate(incident);
  return (
    <Panel title="Details" className={className}>
      <dl className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3.5 pt-1 pb-3.5 max-sm:grid-cols-[84px_minmax(0,1fr)]">
        <Row label="Severity">
          <SeverityBadge severity={incident.severity} />
          {canRespond && (
            <SeverityMenu incident={incident}>
              <Button variant="ghost" size="compact">
                Change
              </Button>
            </SeverityMenu>
          )}
        </Row>
        <Row label="Service">
          <Link
            className="truncate underline-offset-2 hover:underline"
            to={`/orgs/${orgId}/services/${incident.service.id}`}
          >
            {incident.service.name}
          </Link>
        </Row>
        <Row label="Team">
          {incident.service.teamName ?? <span className="text-ink-3">None</span>}
        </Row>
        <Row label="Assignee">
          {canRespond ? (
            <div className="grid w-full gap-1">
              <Combobox
                aria-label="Assignee"
                value={incident.assignee?.id ?? null}
                placeholder="Unassigned"
                onChange={(id) => {
                  const name = members.data?.find((m) => m.user.id === id)?.user.name;
                  void update({ assigneeId: id }, `Assigned to ${name ?? 'them'}`);
                }}
                options={(members.data ?? []).map((m) => ({
                  value: m.user.id,
                  label: m.user.name,
                }))}
              />
              {incident.assignee?.id !== me?.id && me && (
                <button
                  type="button"
                  className="justify-self-start text-xs text-brand-ink underline-offset-2 hover:underline"
                  onClick={() => void update({ assigneeId: me.id }, 'Assigned to you')}
                >
                  Assign to me
                </button>
              )}
            </div>
          ) : (
            (incident.assignee?.name ?? <span className="text-ink-3">Unassigned</span>)
          )}
        </Row>
        <Row label="Responders">
          {incident.responders.length > 0 && <AvatarStack users={incident.responders} />}
          {canRespond && (
            <Button variant="ghost" size="compact" icon={<UserPlus />} onClick={onAddResponder}>
              Add
            </Button>
          )}
        </Row>
        <Row label="Dedup key">
          <span className="mono min-w-0 truncate text-[12.5px]">{incident.dedupKey}</span>
          <CopyButton value={incident.dedupKey} label="Copy dedup key" />
        </Row>
      </dl>
    </Panel>
  );
}

function StepKey({ state, n }: { state: 'done' | 'next' | 'future'; n: number }) {
  return (
    <span
      className={cn(
        'mono relative z-[1] grid size-[22px] place-items-center rounded-full border bg-surface text-2xs font-semibold',
        state === 'done' && 'border-ink bg-ink text-bg',
        state === 'next' && 'border-brand text-brand-ink',
        state === 'future' && 'border-line text-ink-2',
      )}
    >
      {n}
    </span>
  );
}

function who(targets: string[]) {
  return targets.length > 1 ? `${targets.length} people` : (targets[0] ?? 'No one');
}

export function EscalationPanel({
  incident,
  className,
}: {
  incident: Incident;
  className?: string;
}) {
  const orgId = useOrgId();
  const { escalation: e, status } = incident;
  // The next level only counts down while the incident is still triggered.
  const counting = status === 'triggered' && !!e.nextAt && !e.exhausted;
  useNow(counting ? 1000 : 60_000);
  const overdue = counting && secondsUntil(e.nextAt!) <= 0;
  return (
    <Panel
      className={className}
      title={
        <>
          Escalation ·{' '}
          <Link
            className="underline-offset-2 hover:underline"
            to={`/orgs/${orgId}/escalation-policies/${e.policyId}`}
          >
            {e.policyName}
          </Link>
        </>
      }
    >
      <ol className="grid px-3.5 pt-1 pb-3.5">
        {e.levels.map((level, idx) => {
          const done = !!level.pagedAt;
          const isNext = counting && level.level === e.currentLevel + 1;
          const state = done ? 'done' : isNext ? 'next' : 'future';
          return (
            <li
              key={level.level}
              className="relative grid grid-cols-[22px_minmax(0,1fr)] gap-2.5 pb-3 before:absolute before:top-[22px] before:bottom-0 before:left-[10.5px] before:w-px before:bg-line last:pb-0 last:before:hidden"
            >
              <StepKey state={state} n={level.level} />
              <div className="min-w-0">
                <b className="font-semibold">{level.label}</b>
                <div className="text-[12.5px] leading-[18px] text-ink-3">
                  {who(level.targets)}
                  {done && (
                    <>
                      {' '}
                      · paged <span className="mono">{formatTimeSeconds(level.pagedAt!)}</span>
                    </>
                  )}
                  {isNext && !overdue && (
                    <>
                      {' '}
                      ·{' '}
                      <span className="mono font-medium text-brand-ink">
                        in <Countdown iso={e.nextAt!} />
                      </span>
                    </>
                  )}
                  {!done &&
                    !isNext &&
                    idx > 0 &&
                    status === 'triggered' &&
                    !e.exhausted &&
                    ' · later'}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {e.exhausted && status === 'triggered' && (
        <p
          role="status"
          className="mx-3.5 mb-3.5 rounded-sm bg-brand-soft px-3 py-2.5 text-sm text-brand-ink"
        >
          <b className="font-semibold">Escalation exhausted.</b> Every level was paged. Use Escalate
          now to page again, or add a responder.
        </p>
      )}
      {status !== 'triggered' && !e.exhausted && (
        <p className="px-3.5 pb-3.5 text-[12.5px] text-ink-3">
          Escalation stopped: this incident is {status}.
        </p>
      )}
    </Panel>
  );
}

export function StatusPagePanel({
  incident,
  canRespond,
  onPostUpdate,
  className,
}: {
  incident: Incident;
  canRespond: boolean;
  onPostUpdate: () => void;
  className?: string;
}) {
  const shown = incident.statusPages;
  return (
    <Panel title="Status page" className={className}>
      {shown.length === 0 ? (
        <p className="px-3.5 pb-3.5 text-sm text-ink-2">
          This service isn't shown on any status page.
        </p>
      ) : (
        <>
          <div className="grid gap-2 px-3.5 pb-3.5">
            {shown.map((p) => (
              <p
                key={`${p.id}-${p.componentName}`}
                className={cn(
                  'rounded-sm px-3 py-2.5 text-sm',
                  p.componentStatus === 'operational'
                    ? 'bg-ok-soft text-ink'
                    : 'bg-brand-soft text-brand-ink',
                )}
              >
                Shown on <b className="font-semibold">{p.title}</b> as{' '}
                <b className="font-semibold">{COMPONENT_STATUS_LABEL[p.componentStatus]}</b> on{' '}
                {p.componentName}
              </p>
            ))}
          </div>
          {canRespond && incident.status !== 'resolved' && (
            <div className="px-3.5 pb-3.5">
              <Button className="w-full" icon={<Globe />} onClick={onPostUpdate}>
                Post public update
              </Button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

export function PostmortemPanel({
  incident,
  canRespond,
  className,
}: {
  incident: Incident;
  canRespond: boolean;
  className?: string;
}) {
  const orgId = useOrgId();
  const create = useCreatePostmortem();
  return (
    <Panel title="Postmortem" className={className}>
      <div className="grid gap-2 px-3.5 pb-3.5 text-sm text-ink-2">
        {incident.postmortemId ? (
          <PostmortemLink orgId={orgId} id={incident.postmortemId} />
        ) : incident.postmortemRequired ? (
          <p>
            Required for {incident.severity}. A draft is created when this incident is resolved, due
            7 days later.
          </p>
        ) : (
          <p>Not required for {incident.severity}.</p>
        )}
        {!incident.postmortemId && canRespond && incident.status === 'resolved' && (
          <Button
            loading={create.isPending}
            icon={<Check />}
            onClick={() =>
              create.mutate(incident.id, {
                onSuccess: () => toast.success('Postmortem draft created'),
                onError: (e) => toast.error(problemMessage(e)),
              })
            }
          >
            Create postmortem
          </Button>
        )}
      </div>
    </Panel>
  );
}

const STATUS_LABEL = { draft: 'Draft', in_review: 'In review', published: 'Published' };

function PostmortemLink({ orgId, id }: { orgId: string; id: string }) {
  const { data } = usePostmortem(id);
  return (
    <p>
      <Link
        className="font-medium text-brand-ink underline-offset-2 hover:underline"
        to={`/orgs/${orgId}/postmortems/${id}`}
      >
        {data ? STATUS_LABEL[data.status] : 'Postmortem'}
      </Link>
      {data?.dueAt && data.status !== 'published' && (
        <>
          {' '}
          · due <span className="mono">{formatDate(data.dueAt)}</span>
        </>
      )}
    </p>
  );
}
