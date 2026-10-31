import { Globe, TriangleAlert } from 'lucide-react';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { useAddNote, useOrg, usePostStatusUpdate } from '@/api/hooks';
import type { Incident, PublicUpdatePhase } from '@/api/types';
import { Markdown } from '@/components/Markdown';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Segmented, Select } from '@/components/ui/form-controls';
import { Textarea } from '@/components/ui/input';
import { problemMessage } from '@/lib/forms';
import { modKey } from '@/lib/shortcuts';

export type ComposerHandle = { focusNote: () => void; focusPublic: () => void };

type Mode = 'internal' | 'public';

const PHASES: { value: PublicUpdatePhase; label: string }[] = [
  { value: 'investigating', label: 'Investigating' },
  { value: 'identified', label: 'Identified' },
  { value: 'monitoring', label: 'Monitoring' },
  { value: 'resolved', label: 'Resolved' },
];

const bodySchema = z.string().trim().min(1, 'Write something first.');

export function Composer({ incident, ref }: { incident: Incident; ref?: Ref<ComposerHandle> }) {
  const org = useOrg();
  const addNote = useAddNote(incident.id);
  const postUpdate = usePostStatusUpdate(incident.id);
  const [mode, setMode] = useState<Mode>('internal');
  const [phase, setPhase] = useState<PublicUpdatePhase>('investigating');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string>();
  const textarea = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({
    focusNote() {
      setPreview(false);
      setTimeout(() => textarea.current?.focus());
    },
    focusPublic() {
      setMode('public');
      setPreview(false);
      setTimeout(() => textarea.current?.focus());
    },
  }));

  const pageTitles = [...new Set(incident.statusPages.map((p) => p.title))];
  const pending = postUpdate.isPending;

  const submit = () => {
    const parsed = bodySchema.safeParse(text);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      textarea.current?.focus();
      return;
    }
    setError(undefined);
    if (mode === 'internal') {
      // Optimistic: clear now, put the text back if the server refuses it.
      setText('');
      addNote.mutate(parsed.data, {
        onError: (e) => {
          setText(parsed.data);
          toast.error(problemMessage(e));
        },
      });
    } else {
      postUpdate.mutate(
        { phase, message: parsed.data },
        {
          onSuccess: () => {
            setText('');
            toast.success(`Public update posted to ${pageTitles.join(', ') || 'status pages'}`);
          },
          onError: (e) => toast.error(problemMessage(e)),
        },
      );
    }
  };

  return (
    <div className="border-b border-line-2 px-3.5 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          aria-label="Update type"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'internal', label: 'Internal note' },
            { value: 'public', label: 'Public update' },
          ]}
        />
        <Segmented
          aria-label="Editor view"
          value={preview ? 'preview' : 'write'}
          onChange={(v) => setPreview(v === 'preview')}
          options={[
            { value: 'write', label: 'Write' },
            { value: 'preview', label: 'Preview' },
          ]}
        />
      </div>
      {mode === 'public' && (
        <div className="mb-2 grid gap-2">
          <p className="flex items-start gap-2 rounded-sm bg-warn-soft px-2.5 py-1.5 text-sm text-ink">
            <TriangleAlert className="mt-px text-warn" aria-hidden />
            Visible on {pageTitles.join(', ') || 'your status pages'} to customers
          </p>
          <div className="flex items-center gap-2">
            <label htmlFor="update-phase" className="text-sm font-medium">
              Phase
            </label>
            <Select
              id="update-phase"
              className="w-[180px]"
              value={phase}
              onValueChange={(v) => setPhase(v as PublicUpdatePhase)}
              options={PHASES}
            />
          </div>
        </div>
      )}
      {preview ? (
        <div className="min-h-16 rounded-sm border border-line bg-surface-2 px-[10px] py-2">
          {text.trim() ? (
            <Markdown>{text}</Markdown>
          ) : (
            <span className="text-ink-3">Nothing to preview.</span>
          )}
        </div>
      ) : (
        <Textarea
          ref={textarea}
          aria-label={mode === 'internal' ? 'Note' : 'Public update'}
          value={text}
          placeholder={
            mode === 'internal'
              ? 'Add a note for responders… (Markdown supported)'
              : 'What should customers know? (Markdown supported)'
          }
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
            if (e.key === 'Escape') e.currentTarget.blur();
          }}
        />
      )}
      {error && (
        <div className="mt-1">
          <FormError>{error}</FormError>
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-3 text-[12.5px] text-ink-3">
        <span>
          {mode === 'internal'
            ? `Visible to ${org.data?.name ?? 'organization'} members only`
            : 'Customers and subscribers will see this'}
        </span>
        <Button
          loading={pending}
          icon={mode === 'public' ? <Globe /> : undefined}
          kbd={`${modKey === '⌘' ? '⌘' : 'Ctrl '}↵`}
          onClick={submit}
        >
          {mode === 'internal' ? 'Add note' : 'Post update'}
        </Button>
      </div>
    </div>
  );
}
