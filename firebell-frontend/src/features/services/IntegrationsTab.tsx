import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, Bell, GitBranch, Plus, RotateCw, Send, Trash2, Webhook } from 'lucide-react';
import { RadioGroup as R } from 'radix-ui';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useCreateIntegration,
  useIntegrations,
  useRevokeIntegration,
  useRole,
  useRotateIntegration,
  useSendTestAlert,
} from '@/api/hooks';
import { integrationTypeSchema } from '@/api/schemas';
import type { Integration, IntegrationType, Service } from '@/api/types';
import { CodeSnippet, CopyField } from '@/components/CopyField';
import { EmptyState } from '@/components/EmptyState';
import { OneTimeSecret } from '@/components/OneTimeSecret';
import { NoPermissionPanel, ProblemPanel } from '@/components/ProblemPanel';
import { RelativeTime } from '@/components/RelativeTime';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import {
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
} from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/menu';
import { TableSkeleton } from '@/components/ui/skeleton';
import { applyProblem, problemMessage } from '@/lib/forms';
import { INTEGRATION_TYPES, snippetFor, type IntegrationSecret } from './integrationSnippets';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  type: integrationTypeSchema,
});
type Values = z.infer<typeof schema>;

const TYPE_ICONS: Record<IntegrationType, typeof Webhook> = {
  generic: Webhook,
  alertmanager: Activity,
  github: GitBranch,
};

function typeLabel(type: IntegrationType) {
  return INTEGRATION_TYPES.find((t) => t.value === type)?.label ?? type;
}

function toSecret(integration: Integration): IntegrationSecret | null {
  if (!integration.ingestUrl || !integration.signingSecret) return null;
  return {
    name: integration.name,
    type: integration.type,
    ingestUrl: integration.ingestUrl,
    signingSecret: integration.signingSecret,
  };
}

function SecretPanel({ secret, onDone }: { secret: IntegrationSecret; onDone: () => void }) {
  const snippet = snippetFor(secret);
  return (
    <OneTimeSecret onDone={onDone}>
      <CopyField label="Ingest URL" value={secret.ingestUrl} />
      <CopyField label="Signing secret" value={secret.signingSecret} />
      <div className="grid min-w-0 gap-1">
        <span className="text-sm font-medium">{snippet.title}</span>
        <CodeSnippet code={snippet.code} label={`Copy ${snippet.title}`} />
      </div>
    </OneTimeSecret>
  );
}

/** Blocks every way out of the dialog, because the secret can't be fetched again. */
function SecretDialog({
  secret,
  title,
  onDone,
}: {
  secret: IntegrationSecret | null;
  title: string;
  onDone: () => void;
}) {
  return (
    <Dialog open={!!secret}>
      <DialogContent
        title={title}
        hideClose
        className="max-w-[640px]"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        {secret && <SecretPanel secret={secret} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  );
}

function AddIntegrationDialog({
  serviceId,
  open,
  onOpenChange,
  onCreated,
}: {
  serviceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (integration: Integration) => void;
}) {
  const create = useCreateIntegration(serviceId);
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: '', type: 'generic' },
  });
  const errors = form.formState.errors;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          form.reset();
          setError(undefined);
        }
      }}
    >
      <DialogContent
        title="Add integration"
        description="An integration is how alerts reach this service."
      >
        <form
          noValidate
          className="grid gap-3"
          onSubmit={form.handleSubmit((values) => {
            setError(undefined);
            create.mutate(values, {
              onSuccess: (integration) => {
                form.reset();
                onCreated(integration);
              },
              onError: (e) =>
                setError(applyProblem(e, form.setError, ['name', 'type']) ?? undefined),
            });
          })}
        >
          <Field label="Name" error={errors.name?.message}>
            <Input autoFocus placeholder="Production Alertmanager" {...form.register('name')} />
          </Field>
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => (
              <div className="grid gap-1">
                <span id="integration-type" className="text-sm font-medium">
                  Type
                </span>
                <R.Root
                  aria-labelledby="integration-type"
                  value={field.value}
                  onValueChange={field.onChange}
                  className="grid gap-1.5"
                >
                  {INTEGRATION_TYPES.map((t) => {
                    const Icon = TYPE_ICONS[t.value];
                    return (
                      <R.Item
                        key={t.value}
                        value={t.value}
                        aria-label={t.label}
                        className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-2.5 rounded-sm border border-line px-3 py-2 text-left transition-colors duration-150 hover:border-ink-3 data-[state=checked]:border-brand data-[state=checked]:bg-brand-soft"
                      >
                        <Icon className="mt-0.5 text-ink-2" aria-hidden />
                        <span className="font-medium text-ink">{t.label}</span>
                        <span className="col-start-2 text-sm text-ink-2">{t.description}</span>
                      </R.Item>
                    );
                  })}
                </R.Root>
              </div>
            )}
          />
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create integration
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function IntegrationsTab({ service }: { service: Service }) {
  const { can } = useRole();
  const isAdmin = can('admin');
  const query = useIntegrations(service.id, isAdmin);
  const rotate = useRotateIntegration(service.id);
  const revoke = useRevokeIntegration(service.id);
  const test = useSendTestAlert();
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<{ title: string; value: IntegrationSecret } | null>(null);
  const [rotating, setRotating] = useState<Integration | null>(null);
  const [revoking, setRevoking] = useState<Integration | null>(null);
  const sendTest = test.mutate;
  const testing = test.isPending ? test.variables : undefined;

  const columns = useMemo(
    (): Column<Integration>[] => [
      { id: 'name', header: 'Name', primary: true, cell: (i) => i.name },
      {
        id: 'type',
        header: 'Type',
        cell: (i) => {
          const Icon = TYPE_ICONS[i.type];
          return (
            <span className="inline-flex items-center gap-1.5">
              <Icon aria-hidden className="text-ink-3" />
              {typeLabel(i.type)}
            </span>
          );
        },
      },
      {
        id: 'key',
        header: 'Key',
        cell: (i) => <code className="mono text-sm text-ink">{i.keyPrefix}…</code>,
      },
      {
        id: 'used',
        header: 'Last used',
        cell: (i) =>
          i.lastUsedAt ? (
            <RelativeTime iso={i.lastUsedAt} />
          ) : (
            <span className="text-ink-3">Never</span>
          ),
      },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        width: '132px',
        cell: (i) => (
          <span className="inline-flex items-center gap-0.5">
            <Tooltip content="Send a test alert">
              <Button
                variant="ghost"
                size="icon-compact"
                icon={<Send />}
                loading={testing === i.id}
                aria-label={`Send a test alert through ${i.name}`}
                onClick={() =>
                  sendTest(i.id, {
                    onSuccess: () => toast.success(`Test alert sent through ${i.name}`),
                    onError: (e) => toast.error(problemMessage(e)),
                  })
                }
              />
            </Tooltip>
            <Tooltip content="Rotate secret">
              <Button
                variant="ghost"
                size="icon-compact"
                icon={<RotateCw />}
                aria-label={`Rotate secret for ${i.name}`}
                onClick={() => setRotating(i)}
              />
            </Tooltip>
            <Tooltip content="Revoke">
              <Button
                variant="ghost"
                size="icon-compact"
                icon={<Trash2 />}
                aria-label={`Revoke ${i.name}`}
                onClick={() => setRevoking(i)}
              />
            </Tooltip>
          </span>
        ),
      },
    ],
    [sendTest, testing],
  );

  if (!isAdmin) {
    return <NoPermissionPanel detail="Integrations and their keys need the admin role." />;
  }

  const addButton = (
    <Button variant="primary" icon={<Plus />} onClick={() => setAdding(true)}>
      Add integration
    </Button>
  );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[62ch] text-sm text-ink-2">
          Each integration has its own URL and signing secret.
        </p>
        {!!query.data?.length && addButton}
      </div>
      {query.isPending && <TableSkeleton label="Loading integrations" rows={3} />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState action={addButton}>
          <Bell aria-hidden className="mr-1 inline-block align-[-2px] text-ink-3" />
          No integrations yet. Add one so alerts can reach {service.name}.
        </EmptyState>
      )}
      {!!query.data?.length && (
        <DataTable
          ariaLabel="Integrations"
          columns={columns}
          data={query.data}
          getRowId={(i) => i.id}
        />
      )}

      <AddIntegrationDialog
        serviceId={service.id}
        open={adding}
        onOpenChange={setAdding}
        onCreated={(integration) => {
          setAdding(false);
          const value = toSecret(integration);
          toast.success(`${integration.name} created`);
          if (value) setSecret({ title: `${integration.name} is ready`, value });
        }}
      />
      <SecretDialog
        secret={secret?.value ?? null}
        title={secret?.title ?? ''}
        onDone={() => setSecret(null)}
      />

      <ConfirmDialog
        open={!!rotating}
        onOpenChange={(open) => {
          if (!open) setRotating(null);
        }}
        title={`Rotate the secret for ${rotating?.name ?? ''}?`}
        description="You'll get a new secret, shown once. The old one keeps working for 24 hours, so you have time to update your sender."
        confirmLabel="Rotate secret"
        loading={rotate.isPending}
        onConfirm={() => {
          if (!rotating) return;
          rotate.mutate(rotating.id, {
            onSuccess: (integration) => {
              setRotating(null);
              toast.success(`Secret rotated for ${integration.name}`);
              const value = toSecret(integration);
              if (value) setSecret({ title: `New secret for ${integration.name}`, value });
            },
            onError: (e) => {
              setRotating(null);
              toast.error(problemMessage(e));
            },
          });
        }}
      />
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        title={`Revoke ${revoking?.name ?? ''}?`}
        description="Alerts sent to its URL are rejected from now on. This can't be undone."
        confirmLabel="Revoke integration"
        destructive
        loading={revoke.isPending}
        onConfirm={() => {
          if (!revoking) return;
          const { id, name } = revoking;
          revoke.mutate(id, {
            onSuccess: () => {
              setRevoking(null);
              toast.success(`${name} revoked`);
            },
            onError: (e) => {
              setRevoking(null);
              toast.error(problemMessage(e));
            },
          });
        }}
      />
    </div>
  );
}
