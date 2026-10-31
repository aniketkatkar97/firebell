import { DateTime } from 'luxon';
import type { Postmortem, TimelineEvent } from '@/api/types';
import { plural } from '@/lib/format';

export type TextSection = 'summary' | 'impact' | 'rootCause' | 'wentWell' | 'wentPoorly';

export const STATUS_LABEL: Record<Postmortem['status'], string> = {
  draft: 'Draft',
  in_review: 'In review',
  published: 'Published',
};

/** "Overdue by 2 days", "Overdue by 5 hours". Null when not late; published is never late. */
export function overdueLabel(
  pm: Pick<Postmortem, 'status' | 'dueAt'>,
  now: DateTime = DateTime.utc(),
): string | null {
  if (pm.status === 'published' || !pm.dueAt) return null;
  const late = now.diff(DateTime.fromISO(pm.dueAt, { zone: 'utc' }), ['days', 'hours', 'minutes']);
  if (late.toMillis() <= 0) return null;
  if (late.days >= 1) return `Overdue by ${plural(late.days, 'day')}`;
  if (late.hours >= 1) return `Overdue by ${plural(late.hours, 'hour')}`;
  return `Overdue by ${plural(Math.max(1, Math.floor(late.minutes)), 'minute')}`;
}

const text = (v: unknown) => (typeof v === 'string' ? v : '');

function actorName(actor: TimelineEvent['actor']) {
  return actor.type === 'system' ? 'Firebell' : actor.name;
}

/** The sentence an imported event becomes. Null for delivery noise that doesn't tell the story. */
export function describeEvent({ type, actor, data }: TimelineEvent): string | null {
  const who = actorName(actor);
  switch (type) {
    case 'incident.triggered':
      return `Incident triggered by ${who}${data.summary ? `: ${text(data.summary)}` : ''}`;
    case 'incident.acknowledged':
      return `${who} acknowledged`;
    case 'incident.unacknowledged':
      return `${who} unacknowledged`;
    case 'incident.resolved':
      return `${who} resolved the incident${data.resolution ? `: ${text(data.resolution)}` : ''}`;
    case 'incident.reopened':
      return `${who} reopened the incident`;
    case 'incident.escalated':
      return `Escalated to level ${String(data.level)}${data.reason ? `: ${text(data.reason)}` : ''}`;
    case 'escalation.exhausted':
      return 'Escalation exhausted: every level was paged and no one acknowledged';
    case 'incident.severity_changed':
      return `${who} changed severity from ${text(data.from)} to ${text(data.to)}`;
    case 'incident.assigned':
      return data.userName ? `${who} assigned this to ${text(data.userName)}` : `${who} unassigned`;
    case 'responder.added':
      return `${who} added ${text(data.userName)} as a responder`;
    case 'note.added':
      return `${who}: ${text(data.body)}`;
    case 'status_update.posted':
      return `Public update (${text(data.phase)}): ${text(data.message)}`;
    case 'alert.grouped':
    case 'notification.sent':
    case 'notification.failed':
    case 'postmortem.created':
      return null;
  }
}

export type TimelineEntry = Postmortem['timeline'][number];

/** Adds the incident's events to what's there, oldest first, skipping anything already imported. */
export function mergeImported(existing: TimelineEntry[], events: TimelineEvent[]): TimelineEntry[] {
  const seen = new Set(existing.map((e) => `${e.at}|${e.text}`));
  const imported = events.flatMap((event) => {
    const description = describeEvent(event);
    if (!description || seen.has(`${event.at}|${description}`)) return [];
    return [{ at: event.at, text: description }];
  });
  return [...existing, ...imported].sort((a, b) => a.at.localeCompare(b.at));
}

/** `![name](url)`, with the characters that would end the alt text escaped. */
export function imageMarkdown(fileName: string, url: string): string {
  return `![${fileName.replace(/[[\]\\]/g, '\\$&')}](${url})`;
}

/** Inserts on its own line at `caret`, so an image never lands mid-sentence. */
export function insertBlock(value: string, caret: number, block: string): string {
  const before = value.slice(0, caret);
  const after = value.slice(caret);
  const lead =
    before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const trail =
    after === '' || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  return `${before}${lead}${block}${trail}${after}`;
}
