import { zodResolver } from '@hookform/resolvers/zod';
import { MessageSquare } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useConnectSlack,
  useDeleteOrg,
  useDisconnectSlack,
  useOrg,
  useReportSettings,
  useRole,
  useSlack,
  useUpdateOrg,
  useUpdateReportSettings,
} from '@/api/hooks';
import type { Org, ReportSettings } from '@/api/types';
import { CopyField } from '@/components/CopyField';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { SectionPanel } from '@/components/SectionPanel';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
} from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Checkbox, Switch } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/menu';
import { PanelSkeleton, Skeleton } from '@/components/ui/skeleton';
import { applyProblem, problemMessage } from '@/lib/forms';
import { timeZoneOptions } from '@/lib/time';
import { DeletionProgress } from './DeletionProgress';

const generalSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  timeZone: z.string().min(1, 'Choose a time zone.'),
});
type GeneralValues = z.infer<typeof generalSchema>;

function GeneralPanel({ org, canEdit }: { org: Org; canEdit: boolean }) {
  const update = useUpdateOrg();
  const [error, setError] = useState<string>();
  const zones = useMemo(() => timeZoneOptions(org.timeZone), [org.timeZone]);
  const form = useForm<GeneralValues>({
    resolver: zodResolver(generalSchema),
    mode: 'onBlur',
    defaultValues: { name: org.name, timeZone: org.timeZone },
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setError(undefined);
        update.mutate(values, {
          onSuccess: () => {
            toast.success('Organization settings saved');
            form.reset(values);
          },
          onError: (e) =>
            setError(applyProblem(e, form.setError, ['name', 'timeZone']) ?? undefined),
        });
      })}
    >
      <SectionPanel
        title="General"
        description={canEdit ? undefined : 'Only admins and owners can change these.'}
        footer={
          canEdit && (
            <Button
              type="submit"
              variant="primary"
              loading={update.isPending}
              disabled={!form.formState.isDirty}
            >
              Save changes
            </Button>
          )
        }
      >
        <div className="grid gap-3">
          <Field label="Name" error={errors.name?.message}>
            <Input disabled={!canEdit} {...form.register('name')} />
          </Field>
          <Controller
            control={form.control}
            name="timeZone"
            render={({ field }) => (
              <Field
                label="Time zone"
                helper="Used for reports and as the default for new schedules."
                error={errors.timeZone?.message}
              >
                <Combobox
                  value={field.value}
                  onChange={field.onChange}
                  options={zones}
                  disabled={!canEdit}
                  searchPlaceholder="Search time zones…"
                />
              </Field>
            )}
          />
          <CopyField label="Slug" value={org.slug} />
          {error && <FormError>{error}</FormError>}
        </div>
      </SectionPanel>
    </form>
  );
}

function SlackPanel({ canEdit }: { canEdit: boolean }) {
  // The Slack endpoints are admin-only, so nothing is fetched for viewers and responders.
  const slack = useSlack(canEdit);
  const connect = useConnectSlack();
  const disconnect = useDisconnectSlack();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const description = 'Post incident updates to channels and acknowledge from Slack.';

  if (!canEdit) {
    return (
      <SectionPanel
        title="Slack"
        description={description}
        actions={
          <Tooltip content="Connecting Slack needs the admin role.">
            <span tabIndex={0} className="inline-block">
              <Button icon={<MessageSquare />} disabled>
                Connect Slack
              </Button>
            </span>
          </Tooltip>
        }
      />
    );
  }
  if (slack.isPending) {
    return (
      <SectionPanel title="Slack" description={description}>
        <Skeleton className="h-4 w-1/2" />
      </SectionPanel>
    );
  }
  if (slack.isError) {
    return <ProblemPanel error={slack.error} onRetry={() => void slack.refetch()} />;
  }
  if (!slack.data.connected) {
    return (
      <SectionPanel
        title="Slack"
        description={description}
        actions={
          <Button
            icon={<MessageSquare />}
            loading={connect.isPending}
            onClick={() =>
              connect.mutate(undefined, {
                onSuccess: () => {
                  // In real mode the page is already navigating away.
                  if (import.meta.env.VITE_API_MOCKS === 'true') toast.success('Slack connected');
                },
                onError: (e) => toast.error(problemMessage(e)),
              })
            }
          >
            Connect Slack
          </Button>
        }
      />
    );
  }
  const workspace = slack.data.teamName ?? 'your workspace';
  return (
    <>
      <SectionPanel
        title="Slack"
        description={
          <>
            Connected to <span className="font-medium text-ink">{workspace}</span>.
          </>
        }
        actions={
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            Disconnect
          </Button>
        }
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Disconnect ${workspace}?`}
        description="Incident updates stop posting to Slack, and people can't acknowledge from Slack."
        confirmLabel="Disconnect Slack"
        destructive
        loading={disconnect.isPending}
        onConfirm={() =>
          disconnect.mutate(undefined, {
            onSuccess: () => {
              toast.success(`Disconnected ${workspace}`);
              setConfirmOpen(false);
            },
            onError: (e) => toast.error(problemMessage(e)),
          })
        }
      />
    </>
  );
}

const RECIPIENTS: { value: ReportSettings['recipients'][number]; label: string }[] = [
  { value: 'owners', label: 'Owners' },
  { value: 'admins', label: 'Admins' },
];

function WeeklyReportPanel({ org, canEdit }: { org: Org; canEdit: boolean }) {
  const report = useReportSettings(canEdit);
  const update = useUpdateReportSettings();
  const description = 'An email summary of the week: incidents, response times and noisy services.';

  if (!canEdit) {
    return (
      <SectionPanel
        title="Weekly report"
        description={`${description} ${org.settings.weeklyReport ? 'It is on.' : 'It is off.'} Only admins and owners can change this.`}
      />
    );
  }
  if (report.isPending) return <PanelSkeleton lines={2} />;
  if (report.isError) {
    return <ProblemPanel error={report.error} onRetry={() => void report.refetch()} />;
  }

  const save = (next: ReportSettings, message: string) =>
    update.mutate(next, {
      onSuccess: () => toast.success(message),
      onError: (e) => toast.error(problemMessage(e)),
    });
  const { weeklyEnabled, recipients } = report.data;

  return (
    <SectionPanel
      title="Weekly report"
      description={description}
      actions={
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          {weeklyEnabled ? 'On' : 'Off'}
          <Switch
            aria-label="Send the weekly report"
            checked={weeklyEnabled}
            disabled={update.isPending}
            onCheckedChange={(checked) =>
              save(
                { weeklyEnabled: checked, recipients: recipients.length ? recipients : ['owners'] },
                checked ? 'Weekly report turned on' : 'Weekly report turned off',
              )
            }
          />
        </label>
      }
    >
      <fieldset disabled={!weeklyEnabled} className="grid gap-1.5">
        <legend className="mb-1 text-sm font-medium">Send to</legend>
        <div className="flex flex-wrap gap-4">
          {RECIPIENTS.map((r) => (
            <label key={r.value} className="flex cursor-pointer items-center gap-2">
              <Checkbox
                disabled={!weeklyEnabled || update.isPending}
                checked={recipients.includes(r.value)}
                onCheckedChange={(checked) => {
                  const next =
                    checked === true
                      ? [...recipients, r.value]
                      : recipients.filter((x) => x !== r.value);
                  if (!next.length) {
                    toast.error('Keep at least one recipient, or turn the report off.');
                    return;
                  }
                  save(
                    { weeklyEnabled, recipients: next },
                    `Weekly report goes to ${next.join(' and ')}`,
                  );
                }}
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
    </SectionPanel>
  );
}

function DeleteOrgDialog({
  org,
  open,
  onOpenChange,
}: {
  org: Org;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useDeleteOrg();
  const [typed, setTyped] = useState('');
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setTyped('');
      setError(undefined);
    }
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Once the saga is running there's nothing to go back to.
        if (!started) onOpenChange(next);
      }}
    >
      <DialogContent
        title={started ? `Deleting ${org.name}` : `Delete ${org.name}?`}
        hideClose={started}
        description={
          started
            ? undefined
            : 'This removes every incident, schedule, service and member. It can’t be undone.'
        }
      >
        {started ? (
          <DeletionProgress orgName={org.name} />
        ) : (
          <form
            className="grid gap-3"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (typed !== org.slug) return;
              setError(undefined);
              remove.mutate(typed, {
                onSuccess: () => setStarted(true),
                onError: (err) => setError(problemMessage(err)),
              });
            }}
          >
            <Field
              label={
                <>
                  Type <code className="mono">{org.slug}</code> to confirm
                </>
              }
            >
              <Input
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="mono"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </Field>
            {error && <FormError>{error}</FormError>}
            <DialogFooter>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                type="submit"
                variant="destructive"
                disabled={typed !== org.slug}
                loading={remove.isPending}
              >
                Delete organization
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function OrgSettingsPage() {
  const org = useOrg();
  const { can } = useRole();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const canEdit = can('admin');

  return (
    <div className="max-w-[760px]">
      <PageHeader title="Settings" />
      {org.isPending && (
        <div className="grid gap-4">
          <PanelSkeleton lines={4} />
          <PanelSkeleton lines={2} />
        </div>
      )}
      {org.isError && <ProblemPanel error={org.error} onRetry={() => void org.refetch()} />}
      {org.isSuccess && (
        <div className="grid gap-4">
          <GeneralPanel key={org.data.id} org={org.data} canEdit={canEdit} />
          <SlackPanel canEdit={canEdit} />
          <WeeklyReportPanel org={org.data} canEdit={canEdit} />
          {can('owner') && (
            <SectionPanel
              danger
              title="Danger zone"
              description="Deleting this organization removes all of its data for everyone."
              actions={
                <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
                  Delete organization
                </Button>
              }
            />
          )}
          <DeleteOrgDialog org={org.data} open={deleteOpen} onOpenChange={setDeleteOpen} />
        </div>
      )}
    </div>
  );
}
