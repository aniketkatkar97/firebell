import { useCallback, useEffect, useRef, useState } from 'react';
import { useUpdatePostmortem, type PostmortemPatch } from '@/api/hooks';
import { ProblemError, toProblem } from '@/api/problem';
import type { Postmortem } from '@/api/types';
import { problemMessage } from '@/lib/forms';
import type { TextSection, TimelineEntry } from './model';

const DEBOUNCE_MS = 800;

/** A timeline row plus a stable key, because rows have no ID and can be reordered by time. */
export type TimelineRow = TimelineEntry & { key: string };

export type Draft = Record<TextSection, string> & { timeline: TimelineRow[] };

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'dirty' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: number }
  | { kind: 'error'; message: string }
  | { kind: 'conflict' };

let rowKey = 0;
export const newRowKey = () => `row-${++rowKey}`;

function toDraft(pm: Postmortem): Draft {
  return {
    summary: pm.summary,
    impact: pm.impact,
    rootCause: pm.rootCause,
    wentWell: pm.wentWell,
    wentPoorly: pm.wentPoorly,
    timeline: pm.timeline.map((e) => ({ ...e, key: newRowKey() })),
  };
}

/**
 * Debounced PATCH of only the changed sections. One request runs at a time, so each carries the
 * `updatedAt` returned by the one before and our own saves can never conflict with each other.
 */
export function useAutosave(pm: Postmortem, editable: boolean) {
  const update = useUpdatePostmortem(pm.id);
  const [draft, setDraft] = useState<Draft>(() => toDraft(pm));
  const [state, setState] = useState<SaveState>({ kind: 'idle' });

  const latest = useRef(draft);
  const dirty = useRef(new Set<keyof Draft>());
  const base = useRef(pm.updatedAt);
  const inFlight = useRef<Promise<void> | null>(null);
  const conflicted = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = update.mutateAsync;

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    if (inFlight.current) return inFlight.current.then(() => flush());
    if (conflicted.current || dirty.current.size === 0) return Promise.resolve();

    const sending = new Set(dirty.current);
    dirty.current.clear();
    const body: PostmortemPatch = {};
    for (const key of sending) {
      if (key === 'timeline') {
        body.timeline = latest.current.timeline.map(({ at, text }) => ({ at, text }));
      } else {
        body[key] = latest.current[key];
      }
    }
    setState({ kind: 'saving' });
    const run = save({ ...body, ifMatch: base.current })
      .then((saved) => {
        base.current = saved.updatedAt;
        inFlight.current = null;
        setState(dirty.current.size ? { kind: 'dirty' } : { kind: 'saved', at: Date.now() });
        if (dirty.current.size) return flush();
      })
      .catch((error: unknown) => {
        inFlight.current = null;
        sending.forEach((k) => dirty.current.add(k));
        if (toProblem(error).status === 412) {
          conflicted.current = true;
          setState({ kind: 'conflict' });
        } else {
          setState({ kind: 'error', message: problemMessage(error) });
        }
      });
    inFlight.current = run;
    return run;
  }, [save]);

  /** For workflow steps: fails rather than moving on while edits are still unsaved. */
  const saveAll = useCallback(async () => {
    await flush();
    if (dirty.current.size > 0) {
      throw new ProblemError({
        type: 'unsaved-changes',
        title: 'Your latest edits are not saved',
        status: 0,
        detail: 'Your latest edits are not saved. Save or reload them first.',
      });
    }
  }, [flush]);

  const change = useCallback(
    (key: keyof Draft, updater: (draft: Draft) => Draft) => {
      if (!editable) return;
      const next = updater(latest.current);
      latest.current = next;
      setDraft(next);
      dirty.current.add(key);
      if (!conflicted.current) setState({ kind: 'dirty' });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [editable, flush],
  );

  const setSection = useCallback(
    (key: TextSection, value: string) => change(key, (d) => ({ ...d, [key]: value })),
    [change],
  );
  const setTimeline = useCallback(
    (updater: (rows: TimelineRow[]) => TimelineRow[]) =>
      change('timeline', (d) => ({ ...d, timeline: updater(d.timeline) })),
    [change],
  );

  /** Takes the server's copy, dropping local edits. Used after a conflict. */
  const adopt = useCallback((fresh: Postmortem) => {
    clearTimeout(timer.current);
    dirty.current.clear();
    conflicted.current = false;
    base.current = fresh.updatedAt;
    const next = toDraft(fresh);
    latest.current = next;
    setDraft(next);
    setState({ kind: 'idle' });
  }, []);

  // A refetch brought someone else's edit. Take it if we have nothing unsaved; if we do, keep the
  // old `base` so the next save gets a 412 and the person is asked, rather than overwriting it.
  useEffect(() => {
    if (pm.updatedAt === base.current) return;
    if (dirty.current.size > 0 || inFlight.current || conflicted.current) return;
    adopt(pm);
  }, [pm, adopt]);

  // Leaving the page must not lose the last few keystrokes.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current.size > 0 || inFlight.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      void flush();
    };
  }, [flush]);

  const getDraft = useCallback(() => latest.current, []);

  return { draft, state, setSection, setTimeline, flush, saveAll, adopt, getDraft };
}
