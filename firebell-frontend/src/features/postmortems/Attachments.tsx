import { CircleAlert, ImagePlus, Paperclip } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fetchUploadUrl, useOrgId, useUploadAttachment } from '@/api/hooks';
import type { Attachment } from '@/api/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/format';
import { problemMessage } from '@/lib/forms';

const MAX_BYTES = 10 * 1024 * 1024;

type Upload = {
  key: number;
  name: string;
  /** 0 to 1; null once the bytes are sent and the server is finishing up. */
  progress: number | null;
  error?: string;
};

let uploadKey = 0;

/** Starts uploads and reports per-file progress. The page owns it, so dropping on a section works. */
export function useUploads(postmortemId: string, onUploaded: (name: string, url: string) => void) {
  const upload = useUploadAttachment(postmortemId);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const start = upload.mutateAsync;

  const patch = (key: number, change: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...change } : u)));

  const addFiles = useCallback(
    (files: File[]) => {
      for (const file of files) {
        const key = ++uploadKey;
        const base: Upload = { key, name: file.name, progress: 0 };
        if (!file.type.startsWith('image/')) {
          setUploads((all) => [...all, { ...base, error: 'Only images can be attached.' }]);
          continue;
        }
        if (file.size > MAX_BYTES) {
          setUploads((all) => [...all, { ...base, error: 'Images can be at most 10 MB.' }]);
          continue;
        }
        setUploads((all) => [...all, base]);
        start({
          file,
          onProgress: (fraction) => patch(key, { progress: fraction < 1 ? fraction : null }),
        })
          .then(({ url }) => {
            setUploads((all) => all.filter((u) => u.key !== key));
            onUploaded(file.name, url);
          })
          .catch((e: unknown) => patch(key, { error: problemMessage(e) }));
      }
    },
    [start, onUploaded],
  );

  const dismiss = (key: number) => setUploads((all) => all.filter((u) => u.key !== key));

  return { uploads, addFiles, dismiss };
}

function UploadRow({ upload, onDismiss }: { upload: Upload; onDismiss: () => void }) {
  if (upload.error) {
    return (
      <li className="grid gap-1 text-sm">
        <span className="truncate font-medium">{upload.name}</span>
        <span role="alert" className="flex items-start gap-1 text-xs text-brand-ink">
          <CircleAlert className="mt-px size-3.5" aria-hidden />
          {upload.error}
        </span>
        <div>
          <Button variant="ghost" size="compact" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </li>
    );
  }
  const percent = upload.progress === null ? 100 : Math.round(upload.progress * 100);
  return (
    <li className="grid gap-1 text-sm">
      <span className="flex justify-between gap-2">
        <span className="truncate font-medium">{upload.name}</span>
        <span className="mono text-xs text-ink-3">
          {upload.progress === null ? 'Finishing' : `${percent}%`}
        </span>
      </span>
      <div
        role="progressbar"
        aria-label={`Uploading ${upload.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-150"
          style={{ width: `${percent}%` }}
        />
      </div>
    </li>
  );
}

export function Attachments({
  attachments,
  editable,
  insertTarget,
  uploads,
  onFiles,
  onDismiss,
  onInsert,
}: {
  attachments: Attachment[];
  editable: boolean;
  /** The section an image will land in. */
  insertTarget: string;
  uploads: Upload[];
  onFiles: (files: File[]) => void;
  onDismiss: (key: number) => void;
  onInsert: (name: string, url: string) => void;
}) {
  const orgId = useOrgId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const insertExisting = (a: Attachment) =>
    fetchUploadUrl(orgId, a.id)
      .then(({ url }) => onInsert(a.fileName, url))
      .catch((e: unknown) => toast.error(problemMessage(e)));

  return (
    <section aria-labelledby="pm-attachments" className="rounded-md border border-line bg-surface">
      <h2 id="pm-attachments" className="label-caps px-3.5 pt-3 pb-2">
        Attachments
      </h2>
      <div className="grid gap-3 px-3.5 pb-3.5">
        {editable && (
          <div
            data-testid="attachment-dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(false);
              onFiles([...e.dataTransfer.files]);
            }}
            className={cn(
              'grid justify-items-center gap-2 rounded-sm border border-dashed border-line px-3 py-4 text-center transition-colors duration-150',
              over && 'border-brand bg-brand-soft',
            )}
          >
            <p className="text-sm text-ink-2">Drop images here, up to 10 MB each</p>
            <Button size="compact" icon={<ImagePlus />} onClick={() => input.current?.click()}>
              Choose images
            </Button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              aria-label="Choose images to attach"
              data-testid="attachment-input"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                onFiles([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
            <p className="text-xs text-ink-3">Inserts into {insertTarget}</p>
          </div>
        )}
        {uploads.length > 0 && (
          <ul className="grid gap-2">
            {uploads.map((u) => (
              <UploadRow key={u.key} upload={u} onDismiss={() => onDismiss(u.key)} />
            ))}
          </ul>
        )}
        {attachments.length > 0 ? (
          <ul className="grid gap-1">
            {attachments.map((a) => (
              <li key={a.id} className="flex items-center gap-2 text-sm">
                <Paperclip className="size-3.5 shrink-0 text-ink-3" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{a.fileName}</span>
                <span className="mono shrink-0 text-xs text-ink-3">{formatBytes(a.size)}</span>
                {editable && (
                  <Button
                    variant="ghost"
                    size="compact"
                    aria-label={`Insert ${a.fileName} into ${insertTarget}`}
                    onClick={() => void insertExisting(a)}
                  >
                    Insert
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          !editable && <p className="text-sm text-ink-3">No attachments.</p>
        )}
      </div>
    </section>
  );
}
