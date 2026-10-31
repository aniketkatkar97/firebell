import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useCreateWebhook, useOrgId, useRole, useWebhooks } from '@/api/hooks';
import { isProblem } from '@/api/problem';
import type { WebhookEndpoint } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { NoPermissionPanel, ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { TableSkeleton } from '@/components/ui/skeleton';
import { applyProblem } from '@/lib/forms';
import { truncateMiddle } from '@/lib/format';
import {
  EventCheckboxes,
  SecretReveal,
  webhookSchema,
  WebhookStatus,
  type WebhookValues,
} from './shared';

function CreateWebhookDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const create = useCreateWebhook();
  const [created, setCreated] = useState<WebhookEndpoint>();
  const [error, setError] = useState<string>();
  const form = useForm<WebhookValues>({
    resolver: zodResolver(webhookSchema),
    mode: 'onBlur',
    defaultValues: { url: '', description: '', events: ['incident.created'] },
  });
  const errors = form.formState.errors;

  const reset = () => {
    form.reset();
    setCreated(undefined);
    setError(undefined);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // The secret never comes back, so it can only be left through "I've saved these".
        if (created) return;
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent
        title={created ? 'Save your signing secret' : 'New webhook'}
        hideClose={!!created}
        className="max-w-[560px]"
      >
        {created ? (
          <SecretReveal
            secret={created.signingSecret ?? ''}
            onDone={() => {
              const id = created.id;
              onOpenChange(false);
              reset();
              void navigate(`/orgs/${orgId}/webhooks/${id}`);
            }}
          />
        ) : (
          <form
            className="grid gap-3"
            noValidate
            onSubmit={form.handleSubmit((values) => {
              setError(undefined);
              create.mutate(
                { ...values, description: values.description || undefined },
                {
                  onSuccess: (hook) => {
                    toast.success(`Webhook created for ${truncateMiddle(hook.url, 40)}`);
                    setCreated(hook);
                  },
                  onError: (e) => {
                    const placed = applyProblem(e, form.setError, ['url', 'description', 'events']);
                    // A backend may send this type without an errors[] entry for the field.
                    if (isProblem(e, 'url-not-allowed') && !e.problem.errors?.length) {
                      form.setError('url', { message: e.problem.detail ?? e.problem.title });
                    } else {
                      setError(placed ?? undefined);
                    }
                  },
                },
              );
            })}
          >
            <Field
              label="URL"
              helper="Must be https and publicly reachable."
              error={errors.url?.message}
            >
              <Input
                autoFocus
                type="url"
                className="mono text-sm"
                placeholder="https://example.com/firebell"
                {...form.register('url')}
              />
            </Field>
            <Field label="Description" error={errors.description?.message}>
              <Input placeholder="What receives these events" {...form.register('description')} />
            </Field>
            <Controller
              control={form.control}
              name="events"
              render={({ field }) => (
                <EventCheckboxes
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.events?.message}
                />
              )}
            />
            {error && <FormError>{error}</FormError>}
            <DialogFooter>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button type="submit" variant="primary" loading={create.isPending}>
                Create webhook
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

const columns: Column<WebhookEndpoint>[] = [
  {
    id: 'url',
    header: 'Endpoint',
    primary: true,
    cell: (h) => (
      <span className="grid min-w-0 gap-0.5">
        <span className="mono text-sm break-all">{truncateMiddle(h.url, 56)}</span>
        {h.description && <span className="text-xs font-normal text-ink-2">{h.description}</span>}
      </span>
    ),
  },
  {
    id: 'events',
    header: 'Events',
    width: '260px',
    cell: (h) => (
      <span className="mono text-sm" title={h.events.join(', ')}>
        {h.events[0]}
        {h.events.length > 1 && <span className="text-ink-3"> +{h.events.length - 1}</span>}
      </span>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    width: '280px',
    cell: (h) => <WebhookStatus hook={h} />,
  },
  {
    id: 'failures',
    header: 'Failures',
    width: '90px',
    align: 'right',
    cell: (h) => <span className="mono text-sm">{h.consecutiveFailures}</span>,
  },
];

function WebhookList() {
  const orgId = useOrgId();
  const webhooks = useWebhooks();
  const [createOpen, setCreateOpen] = useState(false);
  const rowHref = useMemo(() => (h: WebhookEndpoint) => `/orgs/${orgId}/webhooks/${h.id}`, [orgId]);

  return (
    <>
      <PageHeader
        title="Webhooks"
        description="Send incident events to your own systems. Every delivery is signed."
        actions={
          webhooks.data?.length ? (
            <Button variant="primary" icon={<Plus />} onClick={() => setCreateOpen(true)}>
              New webhook
            </Button>
          ) : undefined
        }
      />
      {webhooks.isPending && <TableSkeleton rows={3} label="Loading webhooks" />}
      {webhooks.isError && (
        <ProblemPanel error={webhooks.error} onRetry={() => void webhooks.refetch()} />
      )}
      {webhooks.isSuccess &&
        (webhooks.data.length ? (
          <DataTable
            ariaLabel="Webhooks"
            columns={columns}
            data={webhooks.data}
            getRowId={(h) => h.id}
            getRowHref={rowHref}
          />
        ) : (
          <EmptyState
            action={
              <Button variant="primary" icon={<Plus />} onClick={() => setCreateOpen(true)}>
                New webhook
              </Button>
            }
          >
            No webhooks yet. Add one to send incident events to your own systems.
          </EmptyState>
        ))}
      <CreateWebhookDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}

export default function WebhookListPage() {
  const { can } = useRole();
  if (!can('admin')) {
    return (
      <>
        <PageHeader title="Webhooks" />
        <NoPermissionPanel detail="Webhooks need the admin role. Ask an admin of this organization for access." />
      </>
    );
  }
  return <WebhookList />;
}
