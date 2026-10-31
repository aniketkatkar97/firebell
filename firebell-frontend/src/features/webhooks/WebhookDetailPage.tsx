import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Send } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  useDeleteWebhook,
  useOrgId,
  useRole,
  useRotateWebhookSecret,
  useSendWebhookTest,
  useUpdateWebhook,
  useWebhook,
} from '@/api/hooks';
import { isProblem } from '@/api/problem';
import type { WebhookEndpoint } from '@/api/types';
import { PageHeader } from '@/components/PageHeader';
import { NoPermissionPanel, ProblemPanel } from '@/components/ProblemPanel';
import { SectionPanel } from '@/components/SectionPanel';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Switch } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { PanelSkeleton, TableSkeleton } from '@/components/ui/skeleton';
import { truncateMiddle } from '@/lib/format';
import { applyProblem, problemMessage } from '@/lib/forms';
import { DeliveryLog } from './DeliveryLog';
import {
  disabledReason,
  EventCheckboxes,
  SecretReveal,
  webhookSchema,
  WebhookStatus,
  type WebhookValues,
} from './shared';

function SettingsPanel({ hook }: { hook: WebhookEndpoint }) {
  const update = useUpdateWebhook(hook.id);
  const [error, setError] = useState<string>();
  const form = useForm<WebhookValues>({
    resolver: zodResolver(webhookSchema),
    mode: 'onBlur',
    defaultValues: { url: hook.url, description: hook.description ?? '', events: hook.events },
  });
  const errors = form.formState.errors;
  const enabled = hook.status === 'active';

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setError(undefined);
        update.mutate(values, {
          onSuccess: () => {
            toast.success('Webhook settings saved');
            form.reset(values);
          },
          onError: (e) => {
            const rest = applyProblem(e, form.setError, ['url', 'description', 'events']);
            if (isProblem(e, 'url-not-allowed') && !e.problem.errors?.length) {
              form.setError('url', { message: e.problem.detail ?? e.problem.title });
            } else {
              setError(rest ?? undefined);
            }
          },
        });
      })}
    >
      <SectionPanel
        title="Settings"
        actions={
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            Enabled
            <Switch
              checked={enabled}
              disabled={update.isPending}
              onCheckedChange={(checked) =>
                update.mutate(
                  { status: checked ? 'active' : 'disabled' },
                  {
                    onSuccess: () =>
                      toast.success(checked ? 'Webhook enabled' : 'Webhook disabled'),
                    onError: (e) => toast.error(problemMessage(e)),
                  },
                )
              }
            />
          </label>
        }
        footer={
          <Button
            type="submit"
            variant="primary"
            loading={update.isPending}
            disabled={!form.formState.isDirty}
          >
            Save settings
          </Button>
        }
      >
        <div className="grid gap-3">
          <Field label="URL" error={errors.url?.message}>
            <Input type="url" className="mono text-sm" {...form.register('url')} />
          </Field>
          <Field label="Description" error={errors.description?.message}>
            <Input {...form.register('description')} />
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
        </div>
      </SectionPanel>
    </form>
  );
}

function RotateSecret({
  hook,
  open,
  onOpenChange,
}: {
  hook: WebhookEndpoint;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const rotate = useRotateWebhookSecret(hook.id);
  const [secret, setSecret] = useState<string>();
  return (
    <>
      <ConfirmDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Rotate the signing secret?"
        description="You get a new secret once. Update your receiver with it, or it will start rejecting deliveries."
        confirmLabel="Rotate secret"
        loading={rotate.isPending}
        onConfirm={() =>
          rotate.mutate(undefined, {
            onSuccess: (updated) => {
              onOpenChange(false);
              setSecret(updated.signingSecret ?? '');
            },
            onError: (e) => toast.error(problemMessage(e)),
          })
        }
      />
      <Dialog open={secret !== undefined}>
        <DialogContent title="Save your new signing secret" hideClose className="max-w-[560px]">
          {secret !== undefined && (
            <SecretReveal
              secret={secret}
              onDone={() => {
                setSecret(undefined);
                toast.success('Signing secret rotated');
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function WebhookDetail({ id }: { id: string }) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const webhook = useWebhook(id);
  const sendTest = useSendWebhookTest(id);
  const remove = useDeleteWebhook();
  const [rotateOpen, setRotateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const breadcrumb = (
    <Link to={`/orgs/${orgId}/webhooks`} className="no-underline hover:underline">
      Webhooks
    </Link>
  );

  if (webhook.isPending) {
    return (
      <>
        <PageHeader title="Webhook" breadcrumb={breadcrumb} />
        <div className="grid gap-4">
          <PanelSkeleton lines={5} />
          <TableSkeleton rows={4} label="Loading deliveries" />
        </div>
      </>
    );
  }
  if (webhook.isError) {
    return <ProblemPanel error={webhook.error} onRetry={() => void webhook.refetch()} />;
  }

  const hook = webhook.data;
  const send = () =>
    sendTest.mutate(undefined, {
      onSuccess: () => toast.success(`Test event sent to ${truncateMiddle(hook.url, 40)}`),
      onError: (e) => toast.error(problemMessage(e)),
    });

  return (
    <>
      <PageHeader
        breadcrumb={breadcrumb}
        title={
          <span className="break-all">{hook.description || truncateMiddle(hook.url, 40)}</span>
        }
        actions={
          <>
            <Button icon={<KeyRound />} onClick={() => setRotateOpen(true)}>
              Rotate secret
            </Button>
            <Button
              variant="primary"
              icon={<Send />}
              loading={sendTest.isPending}
              disabled={hook.status === 'disabled'}
              onClick={send}
            >
              Send test
            </Button>
          </>
        }
      />
      <p className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
        <span className="mono min-w-0 text-sm break-all">{truncateMiddle(hook.url, 64)}</span>
        <WebhookStatus hook={hook} compact />
      </p>

      {hook.status === 'disabled' && (
        <p
          role="status"
          className="mb-4 max-w-[760px] rounded-md border border-line bg-warn-soft px-3 py-2 text-sm text-ink"
        >
          {disabledReason(hook)}. Nothing is delivered until you turn it back on in Settings.
        </p>
      )}

      <div className="grid gap-5">
        <div className="grid max-w-[760px] gap-4">
          <SettingsPanel key={hook.id} hook={hook} />
        </div>
        <DeliveryLog webhookId={id} onSendTest={send} />
        <div className="max-w-[760px]">
          <SectionPanel
            danger
            title="Danger zone"
            description="Deleting stops all deliveries and removes this endpoint's log."
            actions={
              <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
                Delete webhook
              </Button>
            }
          />
        </div>
      </div>

      <RotateSecret hook={hook} open={rotateOpen} onOpenChange={setRotateOpen} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this webhook?"
        description="Deliveries stop right away. This can't be undone."
        confirmLabel="Delete webhook"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(hook.id, {
            onSuccess: () => {
              toast.success('Webhook deleted');
              void navigate(`/orgs/${orgId}/webhooks`, { replace: true });
            },
            onError: (e) => toast.error(problemMessage(e)),
          })
        }
      />
    </>
  );
}

export default function WebhookDetailPage() {
  const { id } = useParams();
  const { can } = useRole();
  if (!can('admin')) {
    return (
      <>
        <PageHeader title="Webhook" />
        <NoPermissionPanel detail="Webhooks need the admin role. Ask an admin of this organization for access." />
      </>
    );
  }
  return <WebhookDetail id={id!} />;
}
