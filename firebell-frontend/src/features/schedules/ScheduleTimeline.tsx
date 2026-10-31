import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router';
import { useShifts } from '@/api/hooks';
import type { Schedule, Shift } from '@/api/types';
import { initials, personColour } from '@/components/Avatar';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/form-controls';
import { Tooltip } from '@/components/ui/menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { toZone, viewerZone, zoneAbbr } from '@/lib/time';
import {
  barLabelKind,
  barPosition,
  buildRange,
  coverageGaps,
  hourTicks,
  positionAt,
  rangeLabel,
  shiftDate,
  snapToMinutes,
  timeAtPosition,
  todayIn,
  type TimelineDay,
  type TimelineRange,
} from './timelineGeometry';

const ZOOMS = [1, 7, 14] as const;
type Zoom = (typeof ZOOMS)[number];
type ZoneChoice = 'mine' | 'schedule';

/** Below this the timeline scrolls inside its panel; the page never does. */
const MIN_DAY_PX: Record<Zoom, number> = { 1: 720, 7: 96, 14: 72 };
const SNAP_MINUTES = 30;
const DRAG_THRESHOLD_PX = 5;

/** Range, zoom and display zone live in the URL so a view can be shared. */
export function useTimelineParams(scheduleZone: string) {
  const [params, setParams] = useSearchParams();
  const zoneChoice: ZoneChoice = params.get('zone') === 'schedule' ? 'schedule' : 'mine';
  const zone = zoneChoice === 'schedule' ? scheduleZone : viewerZone();
  const rawZoom = Number(params.get('zoom'));
  const zoom: Zoom = ZOOMS.find((z) => z === rawZoom) ?? 14;
  const rawFrom = params.get('from');
  const from = rawFrom && DateTime.fromISO(rawFrom).isValid ? rawFrom : todayIn(zone);

  // From the live URL, not the last render: two quick clicks must not lose the first change.
  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  return {
    zoneChoice,
    zone,
    zoom,
    from,
    setZone: (z: ZoneChoice) => update({ zone: z === 'schedule' ? 'schedule' : null }),
    setZoom: (z: Zoom) => update({ zoom: z === 14 ? null : String(z) }),
    page: (direction: 1 | -1) => update({ from: shiftDate(from, direction * zoom, zone) }),
    today: () => update({ from: null }),
  };
}

function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const pct = (fraction: number) => `${fraction * 100}%`;

/** "Sat, Oct 31, 09:00 IST" */
function exact(iso: string, zone: string) {
  const dt = toZone(iso, zone);
  return `${dt.toFormat('ccc, LLL d, HH:mm')} ${zoneAbbr(dt)}`;
}

function shiftDuration(shift: Shift) {
  const seconds =
    (DateTime.fromISO(shift.end).toMillis() - DateTime.fromISO(shift.start).toMillis()) / 1000;
  return formatDuration(seconds);
}

function ShiftDetails({ shift, scheduleZone }: { shift: Shift; scheduleZone: string }) {
  return (
    <div className="grid gap-1 py-0.5">
      <div className="font-semibold">
        {shift.user.name}
        <span className="font-normal text-ink-2">
          {' '}
          · {shift.source === 'override' ? 'Override' : (shift.layer ?? 'Rotation')} ·{' '}
          <span className="mono">{shiftDuration(shift)}</span>
        </span>
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <span className="text-ink-3">Your time</span>
        <span className="mono">
          {exact(shift.start, viewerZone())} → {exact(shift.end, viewerZone())}
        </span>
        <span className="text-ink-3">Schedule</span>
        <span className="mono">
          {exact(shift.start, scheduleZone)} → {exact(shift.end, scheduleZone)}
        </span>
      </div>
    </div>
  );
}

function Backdrop({
  range,
  ticks,
  nowFraction,
}: {
  range: TimelineRange;
  ticks: number[];
  nowFraction: number | null;
}) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {range.days.map((day) => (
        <div
          key={day.date}
          className={cn(
            'absolute inset-y-0 border-l border-line-2 first:border-l-0',
            day.isWeekend && 'bg-sunken',
          )}
          style={{ left: pct(day.left), width: pct(day.width) }}
        />
      ))}
      {ticks.map((left) => (
        <div
          key={left}
          className="absolute inset-y-0 border-l border-dotted border-line-2"
          style={{ left: pct(left) }}
        />
      ))}
      {nowFraction !== null && (
        <div
          data-testid="now-line"
          className="absolute inset-y-0 z-[2] w-0.5 -translate-x-1/2 bg-brand"
          style={{ left: pct(nowFraction) }}
        />
      )}
    </div>
  );
}

function RowLabel({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <div
      className={cn(
        'sticky left-0 z-[5] flex w-[84px] shrink-0 items-center border-r border-line-2 bg-surface px-2 text-xs md:w-[132px] md:px-3 md:text-sm',
        strong ? 'font-semibold text-ink' : 'text-ink-2',
      )}
    >
      <span className="line-clamp-2 min-w-0 break-words">{children}</span>
    </div>
  );
}

function DayHeader({ day, today }: { day: TimelineDay; today: string }) {
  const isToday = day.date === today;
  const special = day.hours !== 24;
  return (
    <div
      aria-current={isToday ? 'date' : undefined}
      data-day={day.date}
      data-hours={day.hours}
      className={cn(
        'absolute inset-y-0 grid content-start gap-px overflow-hidden pt-1.5 border-l border-line-2 px-1.5 first:border-l-0',
        day.isWeekend && 'bg-sunken',
      )}
      style={{ left: pct(day.left), width: pct(day.width) }}
    >
      <span className={cn('truncate text-xs', isToday ? 'font-semibold text-ink' : 'text-ink-2')}>
        {day.weekday} {day.dayOfMonth === 1 && `${day.month} `}
        <span className="mono">{day.dayOfMonth}</span>
      </span>
      <span className="flex min-h-4 items-center gap-1 truncate text-2xs">
        {isToday && <span className="font-semibold text-brand-ink">Today</span>}
        {special && (
          <Tooltip
            content={
              day.hours > 24
                ? `Clocks go back: this day has ${day.hours} hours.`
                : `Clocks go forward: this day has ${day.hours} hours.`
            }
          >
            <span tabIndex={0} className="mono rounded-xs bg-warn-soft px-1 font-medium text-warn">
              {day.hours} h
            </span>
          </Tooltip>
        )}
      </span>
    </div>
  );
}

type Row = { id: string; label: string; shifts: Shift[]; final?: boolean; empty?: string };

export function ScheduleTimeline({
  schedule,
  canCreate,
  onCreateOverride,
}: {
  schedule: Schedule;
  canCreate: boolean;
  onCreateOverride: (range: { start: string; end: string }) => void;
}) {
  const view = useTimelineParams(schedule.timeZone);
  const { zone, zoom, from } = view;
  const range = useMemo(() => buildRange(from, zoom, zone), [from, zoom, zone]);
  const fromIso = DateTime.fromMillis(range.startMs).toUTC().toISO()!;
  const toIso = DateTime.fromMillis(range.endMs).toUTC().toISO()!;
  const query = useShifts(schedule.id, fromIso, toIso);
  const now = useNow();
  const today = todayIn(zone, now);
  const [trackRef, trackWidth] = useElementWidth<HTMLDivElement>();
  const [selected, setSelected] = useState<Shift | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const rowsRef = useRef<HTMLDivElement>(null);

  const rows = useMemo((): Row[] => {
    const data = query.data;
    if (!data) return [];
    return [
      ...data.layers.map((layer, i): Row => ({
        id: `layer-${i}`,
        label: layer.name,
        shifts: layer.shifts,
        empty: 'No shifts in this range.',
      })),
      {
        id: 'overrides',
        label: 'Overrides',
        shifts: data.overrides,
        empty: 'No overrides in this range.',
      },
      { id: 'final', label: 'Final schedule', shifts: data.final, final: true },
    ];
  }, [query.data]);

  const ticks = useMemo(() => {
    if (zoom === 1) return hourTicks(range, 2);
    if (zoom === 7) return hourTicks(range, 12).filter((t) => t.label === '12:00');
    return [];
  }, [range, zoom]);
  const tickLefts = useMemo(() => ticks.map((t) => t.left), [ticks]);

  const nowPos = positionAt(range, now);
  const nowFraction = nowPos >= 0 && nowPos <= 1 ? nowPos : null;

  const placed = useMemo(
    () =>
      rows.map((row) =>
        row.shifts.flatMap((shift, i) => {
          const pos = barPosition(range, shift.start, shift.end);
          return pos ? [{ shift, pos, key: `${row.id}:${i}` }] : [];
        }),
      ),
    [rows, range],
  );
  const firstKey = placed.flat()[0]?.key ?? null;
  const allKeys = useMemo(() => new Set(placed.flat().map((b) => b.key)), [placed]);
  const tabKey = activeKey && allKeys.has(activeKey) ? activeKey : firstKey;

  // Roving focus: Tab reaches the timeline once, then arrows move between shifts.
  const onBarKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (!target.dataset.shiftKey) return;
    const all = [...(rowsRef.current?.querySelectorAll<HTMLElement>('[data-shift-key]') ?? [])];
    const inRow = (row: string | undefined) => all.filter((el) => el.dataset.rowIndex === row);
    const row = inRow(target.dataset.rowIndex);
    const index = row.indexOf(target);
    let next: HTMLElement | undefined;
    if (e.key === 'ArrowRight') next = row[index + 1];
    else if (e.key === 'ArrowLeft') next = row[index - 1];
    else if (e.key === 'Home') next = row[0];
    else if (e.key === 'End') next = row[row.length - 1];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const step = e.key === 'ArrowUp' ? -1 : 1;
      const left = target.getBoundingClientRect().left;
      for (let r = Number(target.dataset.rowIndex) + step; r >= 0 && r < rows.length; r += step) {
        const candidates = inRow(String(r));
        if (candidates.length === 0) continue;
        next = candidates.reduce((best, el) =>
          Math.abs(el.getBoundingClientRect().left - left) <
          Math.abs(best.getBoundingClientRect().left - left)
            ? el
            : best,
        );
        break;
      }
    } else {
      return;
    }
    e.preventDefault();
    next?.focus();
  };

  // Drag on the Final row, mouse only. Touch scrolls the timeline and uses the form instead.
  const [drag, setDrag] = useState<{ startMs: number; endMs: number } | null>(null);
  const origin = useRef<{ x: number; pointerId: number; startMs: number } | null>(null);
  const dragging = useRef(false);

  const msAt = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ms = timeAtPosition(range, (e.clientX - rect.left) / rect.width);
    return Math.min(range.endMs, Math.max(range.startMs, snapToMinutes(ms, zone, SNAP_MINUTES)));
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!canCreate || e.pointerType !== 'mouse' || e.button !== 0) return;
    origin.current = { x: e.clientX, pointerId: e.pointerId, startMs: msAt(e) };
    dragging.current = false;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = origin.current;
    if (!start) return;
    if (!dragging.current) {
      if (Math.abs(e.clientX - start.x) < DRAG_THRESHOLD_PX) return;
      dragging.current = true;
      // Captured only once it's a drag, so a plain click still lands on the shift under it.
      e.currentTarget.setPointerCapture(start.pointerId);
    }
    const here = msAt(e);
    setDrag({ startMs: Math.min(start.startMs, here), endMs: Math.max(start.startMs, here) });
  };
  const endDrag = () => {
    const wasDragging = dragging.current;
    origin.current = null;
    dragging.current = false;
    if (wasDragging && drag && drag.endMs > drag.startMs) {
      onCreateOverride({
        start: DateTime.fromMillis(drag.startMs).toUTC().toISO()!,
        end: DateTime.fromMillis(drag.endMs).toUTC().toISO()!,
      });
    }
    setDrag(null);
  };

  // Both names when the range crosses a change, like "EDT/EST".
  const zoneAbbrOf = (z: string) => {
    const first = zoneAbbr(DateTime.fromMillis(range.startMs, { zone: z }));
    const last = zoneAbbr(DateTime.fromMillis(range.endMs - 1, { zone: z }));
    return first === last ? first : `${first}/${last}`;
  };
  const label = rangeLabel(range);

  return (
    <section aria-label="Schedule timeline" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              icon={<ChevronLeft />}
              aria-label={`Previous ${zoom === 1 ? 'day' : `${zoom} days`}`}
              onClick={() => view.page(-1)}
            />
            <Button onClick={view.today}>Today</Button>
            <Button
              size="icon"
              icon={<ChevronRight />}
              aria-label={`Next ${zoom === 1 ? 'day' : `${zoom} days`}`}
              onClick={() => view.page(1)}
            />
          </div>
          <span aria-live="polite" className="mono text-sm font-medium text-ink">
            {label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            aria-label="Zoom"
            value={String(zoom)}
            onChange={(z) => view.setZoom(Number(z) as Zoom)}
            options={ZOOMS.map((z) => ({
              value: String(z),
              label: z === 1 ? '1 day' : `${z} days`,
            }))}
          />
          <Segmented<ZoneChoice>
            aria-label="Display time zone"
            value={view.zoneChoice}
            onChange={view.setZone}
            options={[
              { value: 'mine', label: `My time zone (${zoneAbbrOf(viewerZone())})` },
              { value: 'schedule', label: `Schedule time zone (${zoneAbbrOf(schedule.timeZone)})` },
            ]}
          />
        </div>
      </div>

      {query.isError && !query.data ? (
        <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-md border border-line bg-surface">
          <div
            role="group"
            tabIndex={0}
            aria-label={`Shifts, ${label}, shown in ${zone}. Use the arrow keys to move between shifts.`}
            className="overflow-x-auto focus-visible:-outline-offset-2"
          >
            <div
              ref={rowsRef}
              data-testid="timeline-rows"
              onKeyDown={onBarKeyDown}
              className="relative"
              style={{ minWidth: `calc(132px + ${zoom * MIN_DAY_PX[zoom]}px)` }}
            >
              <div className="flex border-b border-line bg-surface-2">
                <div className="label-caps sticky left-0 z-[5] flex w-[84px] shrink-0 items-center border-r border-line-2 bg-surface-2 px-2 md:w-[132px] md:px-3">
                  {zoneAbbrOf(zone)}
                </div>
                <div ref={trackRef} className="relative h-[62px] min-w-0 flex-1">
                  {range.days.map((day) => (
                    <DayHeader key={day.date} day={day} today={today} />
                  ))}
                  {nowFraction !== null && (
                    <span
                      className="mono absolute bottom-0 z-[3] -translate-x-1/2 rounded-t-xs bg-brand px-1 text-2xs font-medium text-on-brand"
                      style={{ left: pct(nowFraction) }}
                    >
                      Now
                    </span>
                  )}
                </div>
              </div>

              {zoom === 1 && (
                <div className="flex border-b border-line-2">
                  <div className="sticky left-0 z-[5] w-[84px] shrink-0 border-r border-line-2 bg-surface md:w-[132px]" />
                  <div className="relative h-6 min-w-0 flex-1">
                    {ticks.map((t) => (
                      <span
                        key={t.ms}
                        className="mono absolute top-1 pl-1 text-2xs text-ink-3"
                        style={{ left: pct(t.left) }}
                      >
                        {t.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {query.isPending &&
                Array.from({ length: 3 }, (_, i) => (
                  <div key={i} className="flex border-b border-line-2 last:border-0">
                    <RowLabel>
                      <Skeleton className="h-3 w-14" />
                    </RowLabel>
                    <div className="flex h-10 flex-1 items-center gap-1 px-2">
                      <Skeleton className="h-8 flex-1" />
                      <Skeleton className="h-8 flex-1" />
                    </div>
                  </div>
                ))}

              {rows.map((row, rowIndex) => {
                const bars = placed[rowIndex] ?? [];
                const gaps = row.final ? coverageGaps(range, row.shifts) : [];
                return (
                  <div
                    key={row.id}
                    role="group"
                    aria-label={row.label}
                    className={cn(
                      'flex border-b border-line-2 last:border-0',
                      row.final && 'border-t border-t-line bg-surface',
                    )}
                  >
                    <RowLabel strong={row.final}>{row.label}</RowLabel>
                    <div
                      data-testid={row.final ? 'final-row' : undefined}
                      className={cn(
                        'relative min-w-0 flex-1',
                        row.final ? 'h-12' : 'h-10',
                        row.final && canCreate && 'cursor-crosshair select-none',
                      )}
                      onPointerDown={row.final ? onPointerDown : undefined}
                      onPointerMove={row.final ? onPointerMove : undefined}
                      onPointerUp={row.final ? endDrag : undefined}
                      onPointerCancel={row.final ? endDrag : undefined}
                    >
                      <Backdrop range={range} ticks={tickLefts} nowFraction={nowFraction} />
                      {bars.length === 0 && row.empty && (
                        <span className="absolute inset-y-0 left-2 flex items-center text-xs text-ink-2">
                          {row.empty}
                        </span>
                      )}
                      {gaps.map((gap) => {
                        const left = positionAt(range, gap.startMs);
                        const width = positionAt(range, gap.endMs) - left;
                        return (
                          <span
                            key={gap.startMs}
                            className="absolute inset-y-1 flex items-center overflow-hidden rounded-xs border border-dashed border-brand-ink bg-brand-soft px-1.5 text-xs whitespace-nowrap text-brand-ink"
                            style={{ left: pct(left), width: pct(width) }}
                          >
                            {width * trackWidth >= 80 ? 'Nobody on call' : ''}
                            {width * trackWidth < 80 && (
                              <span className="sr-only">Nobody on call</span>
                            )}
                          </span>
                        );
                      })}
                      {bars.map(({ shift, pos, key }) => {
                        const kind = barLabelKind(pos.width * trackWidth);
                        const isOverride = shift.source === 'override';
                        return (
                          <Tooltip
                            key={key}
                            content={
                              <ShiftDetails shift={shift} scheduleZone={schedule.timeZone} />
                            }
                          >
                            <button
                              type="button"
                              data-shift-key={key}
                              data-initials={
                                kind === 'initials' ? initials(shift.user.name) : undefined
                              }
                              data-row-index={rowIndex}
                              data-left={pos.left}
                              data-width={pos.width}
                              tabIndex={key === tabKey ? 0 : -1}
                              aria-label={`${shift.user.name}, ${isOverride ? 'override, ' : ''}${exact(shift.start, zone)} to ${exact(shift.end, zone)}`}
                              aria-pressed={selected === shift}
                              onFocus={() => setActiveKey(key)}
                              onClick={() => setSelected(shift)}
                              className={cn(
                                'absolute inset-y-1 z-[1] overflow-hidden rounded-xs px-1.5 text-left text-xs font-medium whitespace-nowrap text-on-person focus-visible:z-[4] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-on-person',
                                isOverride && 'border-l-[3px] border-on-person',
                                // A pseudo-element, so the accessible name stays the full name.
                                kind === 'initials' && 'before:content-[attr(data-initials)]',
                                selected === shift && 'ring-2 ring-ink ring-offset-1',
                                row.final && canCreate && 'cursor-pointer',
                              )}
                              style={{
                                left: `calc(${pct(pos.left)} + 1px)`,
                                width: `max(3px, calc(${pct(pos.width)} - 2px))`,
                                backgroundColor: personColour(shift.user),
                              }}
                            >
                              {kind === 'full' && (
                                <span className="truncate">{shift.user.name}</span>
                              )}
                            </button>
                          </Tooltip>
                        );
                      })}
                      {row.final && drag && (
                        <div
                          data-testid="drag-selection"
                          className="pointer-events-none absolute inset-y-0.5 z-[3] rounded-xs border-2 border-brand bg-brand-soft"
                          style={{
                            left: pct(positionAt(range, drag.startMs)),
                            width: pct(
                              positionAt(range, drag.endMs) - positionAt(range, drag.startMs),
                            ),
                          }}
                        >
                          <span className="mono block truncate px-1 text-2xs leading-[40px] font-medium text-brand-ink">
                            {DateTime.fromMillis(drag.startMs, { zone }).toFormat('HH:mm')}–
                            {DateTime.fromMillis(drag.endMs, { zone }).toFormat('HH:mm')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="min-h-9 border-t border-line-2 px-3 py-2 text-xs text-ink-3">
            <div aria-live="polite">
              {selected ? (
                <div className="text-ink">
                  <ShiftDetails shift={selected} scheduleZone={schedule.timeZone} />
                </div>
              ) : (
                <>
                  Select a shift to see its exact times.
                  {canCreate && (
                    <span className="max-md:hidden">
                      {' '}
                      Drag along the Final schedule row to add an override.
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
