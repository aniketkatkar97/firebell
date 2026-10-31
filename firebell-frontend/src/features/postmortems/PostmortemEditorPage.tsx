import { CircleAlert, Lock } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  fetchIncidentTimeline,
  useMe,
  useOrgId,
  usePostmortem,
  usePublishPostmortem,
  useRole,
  useSubmitPostmortem,
} from '@/api/hooks';
import type { Postmortem } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { SeverityBadge } from '@/components/SeverityBadge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Tooltip } from '@/components/ui/menu';
import { PanelSkeleton, Skeleton } from '@/components/ui/skeleton';
import { formatAge, formatDuration, incidentNumber } from '@/lib/format';
import { problemMessage } from '@/lib/forms';
import { formatDate, secondsSince } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { ActionItems } from './ActionItems';
import { Attachments, useUploads } from './Attachments';
import { imageMarkdown, insertBlock, mergeImported, overdueLabel, type TextSection } from './model';
import { PostmortemStatusChip } from './PostmortemStatusChip';
import { MarkdownSection, TimelineSection, type FocusTarget } from './Sections';
import { newRowKey, useAutosave, type SaveState } from './useAutosave';

const SECTIONS: { key: TextSection; title: string; hint: string }[] = [
  { key: 'summary', title: 'Summary', hint: 'What happened, in two or three sentences.' },
  { key: 'impact', title: 'Customer impact', hint: 'Who was affected, how, and for how long.' },
  { key: 'rootCause', title: 'Root cause', hint: 'Why it happened, and why it was possible.' },
];
const SECTIONS_AFTER_TIMELINE: typeof SECTIONS = [
  { key: 'wentWell', title: 'What went well', hint: 'What should we keep doing?' },
  { key: 'wentPoorly', title: 'What went poorly', hint: 'What slowed the response down?' },
];

function SaveIndicator({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  return (
    <span className="flex items-center gap-2 text-sm text-ink-3">
      {/* Only the state change is announced, not every tick of "10s ago". */}
      <span role="status" className="sr-only">
        {state.kind === 'saved' ? 'Saved' : state.kind === 'error' ? 'Not saved' : ''}
      </span>
      {state.kind === 'dirty' && 'Unsaved changes'}
      {state.kind === 'saving' && 'Saving…'}
      {state.kind === 'saved' && <SavedAgo at={state.at} />}
      {state.kind === 'error' && (
        <>
          <span className="flex items-center gap-1 text-brand-ink">
            <CircleAlert className="size-3.5" aria-hidden />
            Not saved: {state.message}
          </span>
          <Button size="compact" onClick={onRetry}>
            Retry
          </Button>
        </>
      )}
    </span>
  );
}

function SavedAgo({ at }: { at: number }) {
  const now = useNow(1000);
  const seconds = Math.max(0, Math.floor((now - at) / 1000));
  return (
    <span aria-hidden>{seconds < 5 ? 'Saved just now' : `Saved ${formatAge(seconds)} ago`}</span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-3">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2 text-ink">{children}</dd>
    </>
  );
}

function IncidentFacts({ pm }: { pm: Postmortem }) {
  const orgId = useOrgId();
  const { incident } = pm;
  const overdue = overdueLabel(pm);
  const between = (from: string, to: string) => secondsSince(from) - secondsSince(to);
  return (
    <section aria-labelledby="pm-incident" className="rounded-md border border-line bg-surface">
      <h2 id="pm-incident" className="label-caps px-3.5 pt-3 pb-2">
        Incident
      </h2>
      <div className="px-3.5 pb-2">
        <Link
          to={`/orgs/${orgId}/incidents/${incident.id}`}
          className="font-medium text-ink underline underline-offset-2"
        >
          <span className="mono text-sm text-ink-2">{incidentNumber(incident.number)}</span>{' '}
          {incident.title}
        </Link>
      </div>
      <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 px-3.5 pb-3.5">
        <Fact label="Severity">
          <SeverityBadge severity={incident.severity} />
        </Fact>
        <Fact label="Duration">
          <span className="mono text-sm">
            {incident.resolvedAt
              ? formatDuration(between(incident.createdAt, incident.resolvedAt))
              : 'Still open'}
          </span>
        </Fact>
        <Fact label="MTTA">
          <span className="mono text-sm">
            {incident.ackedAt
              ? formatDuration(between(incident.createdAt, incident.ackedAt))
              : 'Not acknowledged'}
          </span>
        </Fact>
        <Fact label="Service">
          <span className="truncate">{incident.service.name}</span>
        </Fact>
        <Fact label="Author">
          <PersonLabel user={pm.author} />
        </Fact>
        <Fact label="Due">
          {overdue ? (
            <span className="font-medium text-brand-ink">{overdue}</span>
          ) : pm.dueAt ? (
            <span className="mono text-sm">{formatDate(pm.dueAt)}</span>
          ) : (
            <span className="text-ink-3">No due date</span>
          )}
        </Fact>
      </dl>
    </section>
  );
}

function Workflow({
  pm,
  canWrite,
  beforeTransition,
}: {
  pm: Postmortem;
  canWrite: boolean;
  /** Puts any unsaved text on the server first, so what's reviewed is what's on screen. */
  beforeTransition: () => Promise<void>;
}) {
  const { can } = useRole();
  const submit = useSubmitPostmortem(pm.id);
  const publish = usePublishPostmortem(pm.id);
  const [confirming, setConfirming] = useState(false);
  const number = incidentNumber(pm.incident.number);
  const isAdmin = can('admin');

  const onSubmit = () =>
    beforeTransition()
      .then(() => submit.mutateAsync())
      .then(() => toast.success(`${number} postmortem submitted for review`))
      .catch((e: unknown) => toast.error(problemMessage(e)));

  const onPublish = () =>
    beforeTransition()
      .then(() => publish.mutateAsync())
      .then(() => {
        setConfirming(false);
        toast.success(`${number} postmortem published`);
      })
      .catch((e: unknown) => {
        setConfirming(false);
        toast.error(problemMessage(e));
      });

  return (
    <section aria-labelledby="pm-status" className="rounded-md border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
        <h2 id="pm-status" className="label-caps">
          Status
        </h2>
        <PostmortemStatusChip status={pm.status} />
      </div>
      {pm.status !== 'published' && (
        <div className="grid gap-2 px-3.5 pb-3.5">
          {pm.status === 'draft' &&
            (canWrite ? (
              <Button variant="primary" loading={submit.isPending} onClick={() => void onSubmit()}>
                Submit for review
              </Button>
            ) : (
              <Tooltip content="Only the author or an admin can submit this for review.">
                <span tabIndex={0} className="grid">
                  <Button variant="primary" disabled>
                    Submit for review
                  </Button>
                </span>
              </Tooltip>
            ))}
          {isAdmin ? (
            <Button
              variant={pm.status === 'in_review' ? 'primary' : 'secondary'}
              onClick={() => setConfirming(true)}
            >
              Publish
            </Button>
          ) : (
            <Tooltip content="Publishing needs the admin role.">
              <span tabIndex={0} className="grid">
                <Button disabled>Publish</Button>
              </span>
            </Tooltip>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Publish the ${number} postmortem?`}
        description="It becomes read-only for everyone. Action items can still be checked off."
        confirmLabel="Publish postmortem"
        loading={publish.isPending}
        onConfirm={() => void onPublish()}
      />
    </section>
  );
}

function Editor({ pm }: { pm: Postmortem }) {
  const orgId = useOrgId();
  const { can } = useRole();
  const { data: me } = useMe();
  const query = usePostmortem(pm.id);

  const published = pm.status === 'published';
  const canWrite = can('admin') || me?.id === pm.author.id;
  const editable = !published && canWrite;

  const { draft, state, setSection, setTimeline, flush, saveAll, adopt, getDraft } = useAutosave(
    pm,
    editable,
  );

  const focusRef = useRef<FocusTarget | null>(null);
  const [insertTarget, setInsertTarget] = useState('Summary');
  const [importing, setImporting] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(true);
  const [reloading, setReloading] = useState(false);

  const insertImage = useCallback(
    (name: string, url: string) => {
      const block = imageMarkdown(name, url);
      const target = focusRef.current;
      if (target?.element.isConnected) {
        const { element, id } = target;
        const caret = element.selectionStart ?? element.value.length;
        const section = SECTIONS.concat(SECTIONS_AFTER_TIMELINE).find(
          (s) => s.title === target.label,
        );
        if (section) setSection(section.key, insertBlock(element.value, caret, block));
        else {
          setTimeline((rows) =>
            rows.map((r) =>
              r.key === id ? { ...r, text: insertBlock(element.value, caret, block) } : r,
            ),
          );
        }
        toast.success(`${name} inserted into ${target.label}`);
        return;
      }
      const { summary } = getDraft();
      setSection('summary', insertBlock(summary, summary.length, block));
      toast.success(`${name} inserted into Summary`);
    },
    [getDraft, setSection, setTimeline],
  );

  const { uploads, addFiles, dismiss } = useUploads(pm.id, insertImage);

  const importTimeline = () => {
    setImporting(true);
    fetchIncidentTimeline(orgId, pm.incident.id)
      .then((events) =>
        setTimeline((rows) => {
          const keys = new Map(rows.map((r) => [`${r.at}|${r.text}`, r.key]));
          const merged = mergeImported(rows, events);
          toast.success(`Imported ${merged.length - rows.length} events from the incident`);
          return merged.map((e) => ({
            ...e,
            key: keys.get(`${e.at}|${e.text}`) ?? newRowKey(),
          }));
        }),
      )
      .catch((e: unknown) => toast.error(problemMessage(e)))
      .finally(() => setImporting(false));
  };

  const reload = () => {
    setReloading(true);
    void query
      .refetch()
      .then(({ data }) => {
        if (data) adopt(data);
        setConflictOpen(true);
      })
      .finally(() => setReloading(false));
  };

  const trackFocus = () => {
    if (focusRef.current) setInsertTarget(focusRef.current.label);
  };

  const conflict = state.kind === 'conflict';

  return (
    <>
      <PageHeader
        breadcrumb={
          <>
            <Link to={`/orgs/${orgId}/postmortems`} className="text-ink-3">
              Postmortems
            </Link>{' '}
            / <span className="mono">{incidentNumber(pm.incident.number)}</span>
          </>
        }
        title={pm.incident.title}
        actions={<SaveIndicator state={state} onRetry={() => void flush()} />}
      />

      {published && (
        <div
          role="status"
          className="mb-3.5 flex items-center gap-2 rounded-md bg-ok-soft px-3.5 py-2.5 text-ink"
        >
          <Lock className="shrink-0 text-ok" aria-hidden />
          Published. This postmortem is read-only, except action item checkboxes.
        </div>
      )}
      {!published && !canWrite && (
        <div className="mb-3.5 flex items-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5 text-ink-2">
          <Lock className="shrink-0 text-ink-3" aria-hidden />
          Only {pm.author.name} or an admin can edit this postmortem.
        </div>
      )}
      {conflict && (
        <div
          role="alert"
          className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-md bg-brand-soft px-3.5 py-2.5 text-ink"
        >
          Someone else edited this postmortem. Saving is paused until you reload.
          <Button size="compact" loading={reloading} onClick={reload}>
            Reload
          </Button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,760px)_320px] lg:justify-between">
        <div
          className="grid content-start gap-3.5"
          onFocus={trackFocus}
          onDragOver={(e) => {
            if (editable) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!editable) return;
            e.preventDefault();
            addFiles([...e.dataTransfer.files]);
          }}
        >
          {SECTIONS.map((s) => (
            <MarkdownSection
              key={s.key}
              title={s.title}
              hint={s.hint}
              value={draft[s.key]}
              readOnly={!editable}
              focusRef={focusRef}
              onChange={(v) => setSection(s.key, v)}
            />
          ))}
          <TimelineSection
            rows={draft.timeline}
            readOnly={!editable}
            importing={importing}
            focusRef={focusRef}
            onChange={setTimeline}
            onImport={importTimeline}
          />
          {SECTIONS_AFTER_TIMELINE.map((s) => (
            <MarkdownSection
              key={s.key}
              title={s.title}
              hint={s.hint}
              value={draft[s.key]}
              readOnly={!editable}
              focusRef={focusRef}
              onChange={(v) => setSection(s.key, v)}
            />
          ))}
        </div>

        <aside aria-label="Postmortem details" className="grid content-start gap-3.5">
          <IncidentFacts pm={pm} />
          <Workflow pm={pm} canWrite={canWrite} beforeTransition={saveAll} />
          <ActionItems
            postmortemId={pm.id}
            items={pm.actionItems}
            editable={!published && can('responder')}
            canCheck={can('responder')}
          />
          <Attachments
            attachments={pm.attachments}
            editable={editable}
            insertTarget={insertTarget}
            uploads={uploads}
            onFiles={addFiles}
            onDismiss={dismiss}
            onInsert={insertImage}
          />
        </aside>
      </div>

      <ConfirmDialog
        open={conflict && conflictOpen}
        onOpenChange={setConflictOpen}
        title="Someone else edited this postmortem"
        description="Reload to get their changes. Your edits since the last save will be lost."
        confirmLabel="Reload postmortem"
        loading={reloading}
        onConfirm={reload}
      />
    </>
  );
}

function LoadingEditor() {
  return (
    <>
      <div className="mb-3.5 grid gap-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-7 w-2/3" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,760px)_320px] lg:justify-between">
        <div className="grid content-start gap-3.5">
          <PanelSkeleton lines={4} />
          <PanelSkeleton lines={4} />
        </div>
        <PanelSkeleton lines={6} />
      </div>
    </>
  );
}

export default function PostmortemEditorPage() {
  const { id = '' } = useParams();
  const query = usePostmortem(id);
  if (query.data) return <Editor key={query.data.id} pm={query.data} />;
  if (query.isError) {
    return <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <LoadingEditor />;
}
