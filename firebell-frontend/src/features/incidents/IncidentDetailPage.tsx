import {
  ArrowUp,
  Check,
  CircleCheck,
  Ellipsis,
  FileText,
  Link2,
  Pencil,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Undo2,
  UserPlus,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  useCreatePostmortem,
  useIncident,
  useIncidentActions,
  useMembers,
  useOrgId,
  useRole,
} from '@/api/hooks';
import { isProblem, ProblemError } from '@/api/problem';
import type { Incident } from '@/api/types';
import { usePageCommands } from '@/app/AppShell/commands';
import { AvatarStack } from '@/components/Avatar';
import { Markdown } from '@/components/Markdown';
import { ProblemPanel } from '@/components/ProblemPanel';
import { RelativeTime } from '@/components/RelativeTime';
import { SeverityBadge } from '@/components/SeverityBadge';
import { StatusPill } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogClose, DialogContent, DialogFooter, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/menu';
import { Skeleton, TimelineSkeleton } from '@/components/ui/skeleton';
import { TabCount } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { firstName, incidentNumber, joinNames, plural } from '@/lib/format';
import { problemMessage } from '@/lib/forms';
import { useShortcuts } from '@/lib/shortcuts';
import { formatTimeSeconds, secondsSince } from '@/lib/time';
import { useIncidentRoom } from '@/realtime';
import { AlertsTab, DeliveriesTab } from './AlertsAndDeliveries';
import type { ComposerHandle } from './Composer';
import {
  DetailsPanel,
  EscalationPanel,
  PostmortemPanel,
  SeverityMenu,
  StatusPagePanel,
} from './Rail';
import { TimelineTab } from './TimelineTab';

const REOPEN_WINDOW_SECONDS = 7 * 24 * 3600;

function Sep() {
  return (
    <span aria-hidden className="text-line max-sm:hidden">
      |
    </span>
  );
}

function EditableTitle({ incident, editable }: { incident: Incident; editable: boolean }) {
  const actions = useIncidentActions(incident.id);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(incident.title);

  if (!editing) {
    return (
      <div className="group mb-2 flex items-start gap-2">
        <h1 className="font-title min-w-0 text-2xl">{incident.title}</h1>
        {editable && (
          <Button
            variant="ghost"
            size="icon-compact"
            aria-label="Edit title"
            className="mt-0.5 shrink-0"
            onClick={() => {
              setValue(incident.title);
              setEditing(true);
            }}
          >
            <Pencil />
          </Button>
        )}
      </div>
    );
  }

  const save = () => {
    setEditing(false);
    const title = value.trim();
    if (!title || title === incident.title) return;
    actions
      .update({ title }, incident.version)
      .catch((e: unknown) => toast.error(problemMessage(e)));
  };

  return (
    <div className="mb-2">
      <Input
        autoFocus
        aria-label="Incident title"
        value={value}
        className="font-title h-auto py-1 text-2xl"
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape') setEditing(false);
        }}
      />
    </div>
  );
}

function AddResponderDialog({
  incident,
  open,
  onOpenChange,
}: {
  incident: Incident;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const members = useMembers();
  const actions = useIncidentActions(incident.id);
  const [userId, setUserId] = useState<string>();
  const [message, setMessage] = useState('');
  const options = (members.data ?? [])
    .filter((m) => !incident.responders.some((r) => r.id === m.user.id))
    .map((m) => ({ value: m.user.id, label: m.user.name }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add responder" description="They'll be paged right away.">
        <Field label="Person">
          <Combobox
            value={userId}
            onChange={setUserId}
            options={options}
            placeholder="Choose a person"
          />
        </Field>
        <Field label="Message" helper="Optional. Sent with the page.">
          <Textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button
            variant="primary"
            disabled={!userId}
            loading={actions.isPending}
            onClick={() =>
              actions
                .addResponder(userId!, message || undefined)
                .then(() => {
                  const name = members.data?.find((m) => m.user.id === userId)?.user.name;
                  toast.success(
                    `${name ?? 'Responder'} added to ${incidentNumber(incident.number)}`,
                  );
                  setUserId(undefined);
                  setMessage('');
                  onOpenChange(false);
                })
                .catch((e: unknown) => toast.error(problemMessage(e)))
            }
          >
            Add responder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** All the actions, with toasts and 409 handling, shared by toolbar, keys, palette and mobile bar. */
function useIncidentCommands(incident: Incident) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const actions = useIncidentActions(incident.id);
  const createPostmortem = useCreatePostmortem();
  const number = incidentNumber(incident.number);

  const onError = (e: unknown) => {
    // On a 409 the hook has already rolled back and refetched; say what actually happened.
    const title =
      e instanceof ProblemError && e.status === 409 ? e.problem.title : "That didn't work";
    toast.error(title, { description: problemMessage(e) });
  };

  return {
    acknowledge: () =>
      actions
        .acknowledge()
        .then(() =>
          toast.success(`${number} acknowledged`, {
            action: {
              label: 'Undo',
              onClick: () =>
                actions
                  .unacknowledge()
                  .then(() => toast.success(`${number} unacknowledged`))
                  .catch(onError),
            },
          }),
        )
        .catch(onError),
    unacknowledge: () =>
      actions
        .unacknowledge()
        .then(() => toast.success(`${number} unacknowledged`))
        .catch(onError),
    resolve: (note?: string) =>
      actions
        .resolve(note)
        .then(() => toast.success(`${number} resolved`))
        .catch(onError),
    reopen: () =>
      actions
        .reopen()
        .then(() => toast.success(`${number} reopened`))
        .catch(onError),
    escalate: () =>
      actions
        .escalate()
        .then((i) =>
          i.escalation.exhausted
            ? toast.warning('Every level has been paged. Add a responder instead.')
            : toast.success(`${number} escalated to level ${i.escalation.currentLevel}`),
        )
        .catch(onError),
    copyLink: () =>
      navigator.clipboard.writeText(window.location.href).then(() => toast.success('Link copied')),
    postmortem: () => {
      if (incident.postmortemId) {
        void navigate(`/orgs/${orgId}/postmortems/${incident.postmortemId}`);
        return;
      }
      createPostmortem.mutate(incident.id, {
        onSuccess: (pm) => void navigate(`/orgs/${orgId}/postmortems/${pm.id}`),
        onError: (e) => toast.error(problemMessage(e)),
      });
    },
    isPending: actions.isPending,
  };
}

type Commands = ReturnType<typeof useIncidentCommands>;

function ResolvePopover({
  commands,
  open,
  onOpenChange,
  children,
}: {
  commands: Commands;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const [note, setNote] = useState('');
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-[320px]">
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onOpenChange(false);
            void commands.resolve(note.trim() || undefined);
            setNote('');
          }}
        >
          <Field label="Resolution note" helper="Optional. Added to the timeline.">
            <Textarea
              autoFocus
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter')
                  e.currentTarget.form?.requestSubmit();
              }}
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            icon={<CircleCheck />}
            className="justify-self-end"
          >
            Resolve incident
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function MoreMenu({ incident, commands }: { incident: Incident; commands: Commands }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="More actions">
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <SeverityMenu incident={incident}>
          <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
            <SlidersHorizontal aria-hidden />
            Change severity
          </DropdownMenuItem>
        </SeverityMenu>
        <DropdownMenuItem onSelect={() => void commands.copyLink()}>
          <Link2 aria-hidden />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={commands.postmortem}>
          <FileText aria-hidden />
          {incident.postmortemId ? 'View postmortem' : 'Create postmortem'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Presence({ incidentId }: { incidentId: string }) {
  const viewers = useIncidentRoom(incidentId);
  if (viewers.length === 0) return null;
  const names = joinNames(viewers.map((v) => firstName(v.name)));
  return (
    <div className="ml-auto flex items-center gap-2 text-[12.5px] text-ink-3 max-md:hidden">
      <AvatarStack users={viewers} />
      {names} {viewers.length === 1 ? 'is' : 'are'} viewing
    </div>
  );
}

function Toolbar({
  incident,
  commands,
  canRespond,
  resolveOpen,
  setResolveOpen,
  onAddResponder,
}: {
  incident: Incident;
  commands: Commands;
  canRespond: boolean;
  resolveOpen: boolean;
  setResolveOpen: (open: boolean) => void;
  onAddResponder: () => void;
}) {
  const canReopen =
    !!incident.resolvedAt && secondsSince(incident.resolvedAt) < REOPEN_WINDOW_SECONDS;
  const status = incident.status;
  const escalate = (
    <Button icon={<ArrowUp />} kbd="E" onClick={() => void commands.escalate()}>
      Escalate now
    </Button>
  );
  const addResponder = (
    <Button icon={<UserPlus />} onClick={onAddResponder}>
      Add responder
    </Button>
  );
  return (
    <div
      role="toolbar"
      aria-label="Incident actions"
      className="sticky top-[52px] z-20 my-4 flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface p-2.5 max-md:hidden"
    >
      {canRespond && status === 'triggered' && (
        <>
          <Button
            variant="primary"
            icon={<Check />}
            kbd="A"
            onClick={() => void commands.acknowledge()}
          >
            Acknowledge
          </Button>
          <ResolvePopover commands={commands} open={resolveOpen} onOpenChange={setResolveOpen}>
            <Button kbd="R">Resolve</Button>
          </ResolvePopover>
          {escalate}
          {addResponder}
          <MoreMenu incident={incident} commands={commands} />
        </>
      )}
      {canRespond && status === 'acknowledged' && (
        <>
          <ResolvePopover commands={commands} open={resolveOpen} onOpenChange={setResolveOpen}>
            <Button variant="primary" icon={<CircleCheck />} kbd="R">
              Resolve
            </Button>
          </ResolvePopover>
          <Button icon={<Undo2 />} onClick={() => void commands.unacknowledge()}>
            Unacknowledge
          </Button>
          {escalate}
          {addResponder}
          <MoreMenu incident={incident} commands={commands} />
        </>
      )}
      {canRespond && status === 'resolved' && (
        <>
          {canReopen && (
            <Button variant="primary" icon={<RotateCcw />} onClick={() => void commands.reopen()}>
              Reopen
            </Button>
          )}
          <Button icon={<FileText />} onClick={commands.postmortem}>
            {incident.postmortemId ? 'View postmortem' : 'Create postmortem'}
          </Button>
        </>
      )}
      {!canRespond && <span className="px-1 text-sm text-ink-3">You have view-only access.</span>}
      <Presence incidentId={incident.id} />
    </div>
  );
}

function SheetAction({
  icon,
  children,
  onClick,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <Button size="touch" className="w-full justify-start" icon={icon} onClick={onClick}>
      {children}
    </Button>
  );
}

/** Below 900 px: sticky bottom bar with the primary action large, and a "More" sheet. */
function MobileBar({
  incident,
  commands,
  onAddResponder,
}: {
  incident: Incident;
  commands: Commands;
  onAddResponder: () => void;
}) {
  const [more, setMore] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [note, setNote] = useState('');
  const close = (fn: () => void) => () => {
    setMore(false);
    fn();
  };
  const status = incident.status;
  const canReopen =
    !!incident.resolvedAt && secondsSince(incident.resolvedAt) < REOPEN_WINDOW_SECONDS;

  return (
    <>
      <div
        role="toolbar"
        aria-label="Incident actions"
        className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-surface p-2 pb-[max(8px,env(safe-area-inset-bottom))] md:hidden"
      >
        {status === 'triggered' && (
          <Button
            size="touch"
            variant="primary"
            className="flex-1"
            icon={<Check />}
            onClick={() => void commands.acknowledge()}
          >
            Acknowledge
          </Button>
        )}
        {status === 'acknowledged' && (
          <Button
            size="touch"
            variant="primary"
            className="flex-1"
            icon={<CircleCheck />}
            onClick={() => setResolveOpen(true)}
          >
            Resolve
          </Button>
        )}
        {status === 'resolved' && (
          <Button
            size="touch"
            variant={canReopen ? 'primary' : 'secondary'}
            className="flex-1"
            icon={canReopen ? <RotateCcw /> : <FileText />}
            onClick={() => (canReopen ? void commands.reopen() : commands.postmortem())}
          >
            {canReopen ? 'Reopen' : incident.postmortemId ? 'View postmortem' : 'Create postmortem'}
          </Button>
        )}
        <Button size="touch" icon={<Ellipsis />} onClick={() => setMore(true)}>
          More
        </Button>
      </div>

      <Sheet side="bottom" open={more} onOpenChange={setMore} title="More actions">
        <div className="grid gap-2 p-3">
          {status === 'triggered' && (
            <SheetAction icon={<CircleCheck />} onClick={close(() => setResolveOpen(true))}>
              Resolve
            </SheetAction>
          )}
          {status === 'acknowledged' && (
            <SheetAction icon={<Undo2 />} onClick={close(() => void commands.unacknowledge())}>
              Unacknowledge
            </SheetAction>
          )}
          {status !== 'resolved' && (
            <>
              <SheetAction icon={<ArrowUp />} onClick={close(() => void commands.escalate())}>
                Escalate now
              </SheetAction>
              <SheetAction icon={<UserPlus />} onClick={close(onAddResponder)}>
                Add responder
              </SheetAction>
            </>
          )}
          <SheetAction icon={<Link2 />} onClick={close(() => void commands.copyLink())}>
            Copy link
          </SheetAction>
          {!(status === 'resolved' && !canReopen) && (
            <SheetAction icon={<FileText />} onClick={close(commands.postmortem)}>
              {incident.postmortemId ? 'View postmortem' : 'Create postmortem'}
            </SheetAction>
          )}
        </div>
      </Sheet>

      <Sheet
        side="bottom"
        open={resolveOpen}
        onOpenChange={setResolveOpen}
        title="Resolve incident"
      >
        <form
          className="grid gap-3 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            setResolveOpen(false);
            void commands.resolve(note.trim() || undefined);
            setNote('');
          }}
        >
          <Field label="Resolution note" helper="Optional. Added to the timeline.">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button type="submit" size="touch" variant="primary" icon={<CircleCheck />}>
            Resolve incident
          </Button>
        </form>
      </Sheet>
    </>
  );
}

const MAIN_TABS = ['timeline', 'alerts', 'deliveries'] as const;
type MainTab = (typeof MAIN_TABS)[number];

function DetailLoading() {
  return (
    <div role="status" aria-label="Loading incident">
      <Skeleton className="mb-2 h-4 w-40" />
      <Skeleton className="mb-3 h-8 w-2/3" />
      <Skeleton className="mb-4 h-4 w-1/2" />
      <Skeleton className="mb-4 h-[54px] w-full rounded-md" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-md border border-line bg-surface">
          <TimelineSkeleton />
        </div>
        <Skeleton className="h-64 rounded-md" />
      </div>
    </div>
  );
}

function IncidentDetail({ incident }: { incident: Incident }) {
  const orgId = useOrgId();
  const { can } = useRole();
  const canRespond = can('responder');
  const commands = useIncidentCommands(incident);
  const composer = useRef<ComposerHandle>(null);
  const [params, setParams] = useSearchParams();
  const [resolveOpen, setResolveOpen] = useState(false);
  const [responderOpen, setResponderOpen] = useState(false);

  const tabParam = params.get('tab') as MainTab | null;
  const tab: MainTab = tabParam && MAIN_TABS.includes(tabParam) ? tabParam : 'timeline';
  const setTab = (next: MainTab) =>
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'timeline') out.delete('tab');
        else out.set('tab', next);
        return out;
      },
      { replace: true },
    );

  const focusPublic = () => {
    setTab('timeline');
    setTimeout(() => composer.current?.focusPublic());
  };
  const focusNote = () => {
    setTab('timeline');
    setTimeout(() => composer.current?.focusNote());
  };

  const open = incident.status !== 'resolved';
  useShortcuts(
    {
      a: () => {
        if (incident.status === 'triggered') void commands.acknowledge();
      },
      r: () => {
        if (open) setResolveOpen(true);
      },
      e: () => {
        if (open) void commands.escalate();
      },
      n: focusNote,
    },
    canRespond,
  );

  usePageCommands(
    incidentNumber(incident.number),
    canRespond
      ? [
          ...(incident.status === 'triggered'
            ? [{ id: 'ack', label: 'Acknowledge', run: () => void commands.acknowledge() }]
            : []),
          ...(open
            ? [
                { id: 'resolve', label: 'Resolve', run: () => setResolveOpen(true) },
                { id: 'escalate', label: 'Escalate now', run: () => void commands.escalate() },
              ]
            : []),
        ]
      : [],
  );

  // Keeps the document title honest for anyone landing here from a page.
  useEffect(() => {
    const previous = document.title;
    document.title = `${incidentNumber(incident.number)} · ${incident.title}`;
    return () => {
      document.title = previous;
    };
  }, [incident.number, incident.title]);

  const tabs: { id: MainTab; label: string; count?: number }[] = [
    { id: 'timeline', label: 'Timeline' },
    { id: 'alerts', label: 'Alerts', count: incident.alertCount },
    { id: 'deliveries', label: 'Deliveries' },
  ];

  return (
    <div className="max-md:pb-20">
      <nav aria-label="Breadcrumb" className="mb-1.5 text-sm text-ink-3">
        <Link to={`/orgs/${orgId}/incidents`} className="underline-offset-2 hover:underline">
          Incidents
        </Link>{' '}
        / <span className="mono">{incidentNumber(incident.number)}</span>
      </nav>
      <EditableTitle incident={incident} editable={canRespond} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-2">
        <SeverityBadge severity={incident.severity} />
        <StatusPill status={incident.status} />
        <Sep />
        <span className="inline-flex items-center gap-1.5">
          <Server aria-hidden />
          {incident.service.name}
        </span>
        <Sep />
        <span>
          Started <span className="mono">{formatTimeSeconds(incident.createdAt)}</span> ·{' '}
          {incident.resolvedAt ? 'was open for' : 'open for'}{' '}
          <RelativeTime
            iso={incident.createdAt}
            live
            variant="duration"
            until={incident.resolvedAt}
          />
        </span>
        <Sep />
        <span>{plural(incident.alertCount, 'alert')} grouped</span>
      </div>

      <Toolbar
        incident={incident}
        commands={commands}
        canRespond={canRespond}
        resolveOpen={resolveOpen}
        setResolveOpen={setResolveOpen}
        onAddResponder={() => setResponderOpen(true)}
      />

      <div className="grid gap-5 max-md:mt-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 rounded-md border border-line bg-surface">
          <div
            role="tablist"
            aria-label="Incident sections"
            className="flex gap-0.5 overflow-x-auto border-b border-line px-2"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={(e) => {
                  const i = MAIN_TABS.indexOf(t.id);
                  const go = (n: number) => {
                    const next = MAIN_TABS[(n + MAIN_TABS.length) % MAIN_TABS.length]!;
                    setTab(next);
                    document.getElementById(`tab-${next}`)?.focus();
                  };
                  if (e.key === 'ArrowRight') go(i + 1);
                  if (e.key === 'ArrowLeft') go(i - 1);
                }}
                className={cn(
                  '-mb-px border-b-2 border-transparent px-3 py-2 font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:text-ink focus-visible:-outline-offset-2',
                  tab === t.id && 'border-brand text-ink',
                )}
              >
                {t.label}
                {t.count !== undefined && <TabCount>{t.count}</TabCount>}
              </button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {incident.description && tab === 'timeline' && (
              <div className="border-b border-line-2 px-3.5 py-3 text-ink-2">
                <Markdown>{incident.description}</Markdown>
              </div>
            )}
            {tab === 'timeline' && (
              <TimelineTab incident={incident} composerRef={composer} canRespond={canRespond} />
            )}
            {tab === 'alerts' && <AlertsTab incidentId={incident.id} />}
            {tab === 'deliveries' && <DeliveriesTab incidentId={incident.id} />}
          </div>
        </div>

        <aside aria-label="Incident details" className="grid content-start gap-3.5">
          <DetailsPanel
            className="max-md:order-2"
            incident={incident}
            canRespond={canRespond}
            onAddResponder={() => setResponderOpen(true)}
          />
          <EscalationPanel className="max-md:order-1" incident={incident} />
          <StatusPagePanel
            className="max-md:order-3"
            incident={incident}
            canRespond={canRespond}
            onPostUpdate={focusPublic}
          />
          <PostmortemPanel className="max-md:order-4" incident={incident} canRespond={canRespond} />
        </aside>
      </div>

      {canRespond && (
        <MobileBar
          incident={incident}
          commands={commands}
          onAddResponder={() => setResponderOpen(true)}
        />
      )}
      <AddResponderDialog
        incident={incident}
        open={responderOpen}
        onOpenChange={setResponderOpen}
      />
    </div>
  );
}

export default function IncidentDetailPage() {
  const { id = '' } = useParams();
  const query = useIncident(id);
  if (query.isPending) return <DetailLoading />;
  if (query.isError) {
    return (
      <ProblemPanel
        error={query.error}
        onRetry={
          isProblem(query.error) && query.error.status < 500
            ? undefined
            : () => void query.refetch()
        }
      />
    );
  }
  return <IncidentDetail key={query.data.id} incident={query.data} />;
}
