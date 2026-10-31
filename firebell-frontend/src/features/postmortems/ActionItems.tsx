import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useAddActionItem,
  useDeleteActionItem,
  useMembers,
  useUpdateActionItem,
} from '@/api/hooks';
import type { ActionItem } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboOption } from '@/components/ui/combobox';
import { Field, FormError } from '@/components/ui/field';
import { Checkbox } from '@/components/ui/form-controls';
import { Input, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { applyProblem, problemMessage } from '@/lib/forms';
import { plural } from '@/lib/format';
import { DateTime } from 'luxon';

const UNASSIGNED = 'unassigned';

function useOwnerOptions(): ComboOption[] {
  const members = useMembers();
  return [
    { value: UNASSIGNED, label: 'No owner' },
    ...(members.data ?? []).map((m) => ({ value: m.user.id, label: m.user.name })),
  ];
}

const formatDueDate = (date: string) =>
  DateTime.fromISO(date, { zone: 'utc' }).toFormat('LLL d, yyyy');

function ActionItemRow({
  postmortemId,
  item,
  editable,
  canCheck,
  owners,
}: {
  postmortemId: string;
  item: ActionItem;
  editable: boolean;
  canCheck: boolean;
  owners: ComboOption[];
}) {
  const update = useUpdateActionItem(postmortemId);
  const remove = useDeleteActionItem(postmortemId);
  const [text, setText] = useState(item.text);
  useEffect(() => setText(item.text), [item.text]);

  const patch = (body: Omit<Parameters<typeof update.mutate>[0], 'itemId'>) =>
    update.mutate(
      { itemId: item.id, ...body },
      {
        onError: (e) => toast.error(problemMessage(e)),
      },
    );

  const pendingDone = update.isPending ? update.variables.done : undefined;
  const done = pendingDone ?? item.done;
  const label = item.text;

  return (
    <li className="grid gap-2 border-b border-line-2 px-3.5 py-2.5 last:border-0">
      <div className="flex items-start gap-2">
        <Checkbox
          className="mt-2"
          aria-label={`Done: ${label}`}
          checked={done}
          disabled={!canCheck}
          onCheckedChange={(v) => patch({ done: v === true })}
        />
        {editable ? (
          <Textarea
            aria-label={`Action item text: ${label}`}
            rows={1}
            className={cn(
              'min-h-8 min-w-0 flex-1 resize-none py-1 [field-sizing:content]',
              done && 'text-ink-3 line-through',
            )}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => {
              const trimmed = text.trim();
              if (!trimmed) setText(item.text);
              else if (trimmed !== item.text) patch({ text: trimmed });
            }}
          />
        ) : (
          <span className={cn('min-w-0 flex-1 pt-1.5', done && 'text-ink-3 line-through')}>
            {item.text}
          </span>
        )}
        {editable && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Delete action item: ${label}`}
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(item.id, {
                onSuccess: () => toast.success(`Action item deleted: ${label}`),
                onError: (e) => toast.error(problemMessage(e)),
              })
            }
          >
            {!remove.isPending && <Trash2 />}
          </Button>
        )}
      </div>
      {editable ? (
        <div className="grid grid-cols-2 gap-2 pl-6">
          <Combobox
            aria-label={`Owner: ${label}`}
            value={item.owner?.id ?? UNASSIGNED}
            options={owners}
            onChange={(v) => patch({ ownerId: v === UNASSIGNED ? null : v })}
          />
          <Input
            type="date"
            aria-label={`Due date: ${label}`}
            className="mono px-1.5 text-sm"
            value={item.dueDate ?? ''}
            onChange={(e) => patch({ dueDate: e.target.value || null })}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pl-6 text-sm text-ink-2">
          <PersonLabel user={item.owner} fallback="No owner" />
          {item.dueDate && <span className="mono text-xs">{formatDueDate(item.dueDate)}</span>}
        </div>
      )}
    </li>
  );
}

const schema = z.object({
  text: z.string().trim().min(1, 'Describe the action item.'),
  ownerId: z.string(),
  dueDate: z.string(),
});
type Values = z.infer<typeof schema>;

function AddActionItem({ postmortemId, owners }: { postmortemId: string; owners: ComboOption[] }) {
  const add = useAddActionItem(postmortemId);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { text: '', ownerId: UNASSIGNED, dueDate: '' },
  });

  return (
    <form
      noValidate
      className="grid gap-2 border-t border-line-2 p-3.5"
      onSubmit={handleSubmit((values) => {
        setFormError(null);
        return add
          .mutateAsync({
            text: values.text,
            ownerId: values.ownerId === UNASSIGNED ? null : values.ownerId,
            dueDate: values.dueDate || null,
          })
          .then(() => {
            toast.success(`Action item added: ${values.text}`);
            reset();
          })
          .catch((e: unknown) =>
            setFormError(applyProblem(e, setError, ['text', 'ownerId', 'dueDate'])),
          );
      })}
    >
      <Field label="New action item" error={errors.text?.message}>
        <Input placeholder="What needs to change?" {...register('text')} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Controller
          control={control}
          name="ownerId"
          render={({ field }) => (
            <Field label="Owner">
              <Combobox value={field.value} onChange={field.onChange} options={owners} />
            </Field>
          )}
        />
        <Field label="Due date" error={errors.dueDate?.message}>
          <Input type="date" className="mono px-1.5 text-sm" {...register('dueDate')} />
        </Field>
      </div>
      {formError && <FormError>{formError}</FormError>}
      <div className="flex justify-end">
        <Button type="submit" icon={<Plus />} loading={add.isPending}>
          Add action item
        </Button>
      </div>
    </form>
  );
}

export function ActionItems({
  postmortemId,
  items,
  editable,
  canCheck,
}: {
  postmortemId: string;
  items: ActionItem[];
  /** Everything except the checkbox. Off once published. */
  editable: boolean;
  canCheck: boolean;
}) {
  const owners = useOwnerOptions();
  const done = items.filter((i) => i.done).length;
  return (
    <section aria-labelledby="pm-action-items" className="rounded-md border border-line bg-surface">
      <h2 className="label-caps flex justify-between px-3.5 pt-3 pb-2">
        <span id="pm-action-items">Action items</span>
        <span className="mono normal-case">
          <span aria-hidden>
            {done}/{items.length}
          </span>
          <span className="sr-only">
            {done} of {plural(items.length, 'item')} done
          </span>
        </span>
      </h2>
      {items.length === 0 && !editable && (
        <p className="px-3.5 pb-3.5 text-sm text-ink-3">No action items.</p>
      )}
      {items.length > 0 && (
        <ul>
          {items.map((item) => (
            <ActionItemRow
              key={item.id}
              postmortemId={postmortemId}
              item={item}
              editable={editable}
              canCheck={canCheck}
              owners={owners}
            />
          ))}
        </ul>
      )}
      {editable && <AddActionItem postmortemId={postmortemId} owners={owners} />}
    </section>
  );
}
