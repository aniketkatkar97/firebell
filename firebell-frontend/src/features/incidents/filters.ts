import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { IncidentFilters } from '@/api/keys';

export const TABS = [
  { id: 'open', label: 'Open', status: 'triggered,acknowledged' },
  { id: 'triggered', label: 'Triggered', status: 'triggered' },
  { id: 'acknowledged', label: 'Acknowledged', status: 'acknowledged' },
  { id: 'resolved', label: 'Resolved', status: 'resolved' },
  { id: 'all', label: 'All', status: undefined },
] as const;
export type TabId = (typeof TABS)[number]['id'];

const FILTER_KEYS = ['severity', 'serviceId', 'teamId', 'assigneeId', 'q', 'from', 'to'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

/** Filter state lives in the URL, so every view is shareable. */
export function useIncidentFilters() {
  const [params, setParams] = useSearchParams();

  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'open') as TabId;

  const filters = useMemo(() => {
    const out: IncidentFilters = {};
    for (const key of FILTER_KEYS) {
      const value = params.get(key);
      if (value) out[key] = value;
    }
    return out;
  }, [params]);

  const setFilter = useCallback(
    (key: FilterKey, value: string | undefined) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const setRange = useCallback(
    (from: string | undefined, to: string | undefined) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (from) next.set('from', from);
          else next.delete('from');
          if (to) next.set('to', to);
          else next.delete('to');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const clearFilters = useCallback(
    () =>
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        FILTER_KEYS.forEach((k) => next.delete(k));
        return next;
      }),
    [setParams],
  );

  const tabHref = useCallback(
    (id: TabId) => {
      const next = new URLSearchParams(params);
      if (id === 'open') next.delete('tab');
      else next.set('tab', id);
      const qs = next.toString();
      return qs ? `?${qs}` : '?';
    },
    [params],
  );

  return {
    tab,
    filters,
    setFilter,
    setRange,
    clearFilters,
    tabHref,
    hasFilters: Object.keys(filters).length > 0,
  };
}
