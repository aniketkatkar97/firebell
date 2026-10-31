import { Plus, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode, type RefObject } from 'react';
import { Markdown } from '@/components/Markdown';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/form-controls';
import { Input, Textarea } from '@/components/ui/input';
import { isoToLocalInput, localInputToIso, formatDateTime, viewerZone } from '@/lib/time';
import { newRowKey, type TimelineRow } from './useAutosave';

type Mode = 'write' | 'preview';

/** The textarea an upload goes into. Survives clicking away to the attachments panel. */
export type FocusTarget = { id: string; label: string; element: HTMLTextAreaElement };
export type FocusRef = RefObject<FocusTarget | null>;

const proseArea = 'min-h-[104px] text-md [field-sizing:content]';
const well = 'min-h-[104px] rounded-sm border border-line-2 px-[10px] py-2 text-md';

function SectionShell({
  id,
  title,
  mode,
  onMode,
  readOnly,
  actions,
  children,
}: {
  id: string;
  title: string;
  mode: Mode;
  onMode: (mode: Mode) => void;
  readOnly: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="rounded-md border border-line bg-surface p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-md font-semibold">
          {title}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {!readOnly && actions}
          {!readOnly && (
            <Segmented
              aria-label={`${title} view`}
              value={mode}
              onChange={onMode}
              options={[
                { value: 'write', label: 'Write' },
                { value: 'preview', label: 'Preview' },
              ]}
            />
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

export function MarkdownSection({
  title,
  hint,
  value,
  readOnly,
  focusRef,
  onChange,
}: {
  title: string;
  hint: string;
  value: string;
  readOnly: boolean;
  focusRef: FocusRef;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<Mode>('write');
  const showPreview = readOnly || mode === 'preview';
  return (
    <SectionShell id={id} title={title} mode={mode} onMode={setMode} readOnly={readOnly}>
      {showPreview ? (
        <div className={readOnly ? 'text-md' : well}>
          {value.trim() ? (
            <Markdown>{value}</Markdown>
          ) : (
            <p className="text-ink-3">Nothing written yet.</p>
          )}
        </div>
      ) : (
        <Textarea
          aria-labelledby={id}
          placeholder={`${hint} Markdown supported.`}
          className={proseArea}
          value={value}
          onFocus={(e) => {
            focusRef.current = { id, label: title, element: e.currentTarget };
          }}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </SectionShell>
  );
}

export function TimelineSection({
  rows,
  readOnly,
  importing,
  focusRef,
  onChange,
  onImport,
}: {
  rows: TimelineRow[];
  readOnly: boolean;
  importing: boolean;
  focusRef: FocusRef;
  onChange: (updater: (rows: TimelineRow[]) => TimelineRow[]) => void;
  onImport: () => void;
}) {
  const id = useId();
  const zone = viewerZone();
  const [mode, setMode] = useState<Mode>('write');
  const showPreview = readOnly || mode === 'preview';

  const patch = (key: string, change: Partial<TimelineRow>) =>
    onChange((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));

  return (
    <SectionShell
      id={id}
      title="Timeline"
      mode={mode}
      onMode={setMode}
      readOnly={readOnly}
      actions={
        <Button size="compact" loading={importing} onClick={onImport}>
          Import from incident timeline
        </Button>
      }
    >
      {showPreview ? (
        rows.length === 0 ? (
          <p className="text-md text-ink-3">Nothing written yet.</p>
        ) : (
          <ol className="grid gap-2 text-md">
            {rows.map((row) => (
              <li
                key={row.key}
                className="grid gap-x-3 gap-y-0.5 min-[560px]:grid-cols-[150px_minmax(0,1fr)]"
              >
                <time dateTime={row.at} className="mono pt-0.5 text-xs text-ink-3">
                  {formatDateTime(row.at)}
                </time>
                <Markdown>{row.text}</Markdown>
              </li>
            ))}
          </ol>
        )
      ) : (
        <div className="grid gap-3">
          {rows.length === 0 && (
            <p className="text-ink-3">
              List what happened and when, or import it from the incident.
            </p>
          )}
          {rows.map((row, index) => {
            const label = `Timeline entry ${index + 1}`;
            return (
              <div
                key={row.key}
                role="group"
                aria-label={label}
                className="grid gap-2 min-[560px]:grid-cols-[224px_minmax(0,1fr)_auto]"
              >
                <Input
                  type="datetime-local"
                  aria-label={`${label} time`}
                  className="mono text-sm"
                  value={isoToLocalInput(row.at, zone)}
                  onChange={(e) => {
                    if (e.target.value) {
                      patch(row.key, { at: localInputToIso(e.target.value, zone) });
                    }
                  }}
                />
                <Textarea
                  aria-label={`${label} text`}
                  className="min-h-8 py-1 [field-sizing:content]"
                  value={row.text}
                  onFocus={(e) => {
                    focusRef.current = {
                      id: row.key,
                      label: 'Timeline',
                      element: e.currentTarget,
                    };
                  }}
                  onChange={(e) => patch(row.key, { text: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${label.toLowerCase()}`}
                  onClick={() => onChange((all) => all.filter((r) => r.key !== row.key))}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
          <div>
            <Button
              size="compact"
              icon={<Plus />}
              onClick={() =>
                onChange((all) => [
                  ...all,
                  {
                    key: newRowKey(),
                    at: all[all.length - 1]?.at ?? new Date().toISOString(),
                    text: '',
                  },
                ])
              }
            >
              Add entry
            </Button>
          </div>
        </div>
      )}
    </SectionShell>
  );
}
