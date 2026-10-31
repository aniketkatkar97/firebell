import { zodResolver } from '@hookform/resolvers/zod';
import {
  BellRing,
  CircleAlert,
  CircleCheck,
  Mail,
  MessageSquare,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useAddEmailContact,
  useAddPushSubscription,
  useContactMethods,
  useDeleteContactMethod,
  useTestContactMethod,
} from '@/api/hooks';
import type { ContactMethod } from '@/api/types';
import { ProblemPanel } from '@/components/ProblemPanel';
import { SectionPanel } from '@/components/SectionPanel';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PanelSkeleton } from '@/components/ui/skeleton';
import { applyProblem, problemMessage } from '@/lib/forms';
import { pushAvailability, PUSH_MESSAGE, subscribeThisDevice, type PushAvailability } from './push';

const emailSchema = z.object({ address: z.email('Enter a valid email.') });
type EmailValues = z.infer<typeof emailSchema>;

function Verified({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-ink-2">
      {ok ? (
        <CircleCheck className="size-3.5 text-ok" aria-hidden />
      ) : (
        <CircleAlert className="size-3.5 text-warn" aria-hidden />
      )}
      {ok ? yes : no}
    </span>
  );
}

function MethodRow({
  method,
  icon,
  status,
  onDelete,
}: {
  method: ContactMethod;
  icon: ReactNode;
  status: ReactNode;
  onDelete: () => void;
}) {
  const test = useTestContactMethod();
  const name = method.address ?? method.label;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
      <span className="text-ink-3" aria-hidden>
        {icon}
      </span>
      <div className="grid min-w-0 flex-1 basis-[180px]">
        <span className="break-words text-ink">{name}</span>
        <span className="flex flex-wrap items-center gap-x-2">
          {method.address && method.label !== name && (
            <span className="text-xs text-ink-3">{method.label}</span>
          )}
          {status}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <Button
          size="compact"
          aria-label={`Send test to ${name}`}
          loading={test.isPending}
          onClick={() =>
            test.mutate(method.id, {
              onSuccess: () => toast.success(`Test notification sent to ${name}`),
              onError: (e) => toast.error(problemMessage(e)),
            })
          }
        >
          Send test
        </Button>
        <Button
          variant="ghost"
          size="icon-compact"
          aria-label={`Remove ${name}`}
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

function AddEmailForm() {
  const add = useAddEmailContact();
  const [error, setError] = useState<string>();
  const form = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { address: '' },
  });
  return (
    <form
      noValidate
      className="grid gap-1 border-t border-line-2 px-4 py-3"
      onSubmit={form.handleSubmit(({ address }) => {
        setError(undefined);
        add.mutate(address, {
          onSuccess: () => {
            toast.success(`Added ${address}. Check that inbox for a verification link.`);
            form.reset();
          },
          onError: (e) => setError(applyProblem(e, form.setError, ['address']) ?? undefined),
        });
      })}
    >
      <div className="flex flex-wrap items-start gap-2">
        <Field
          label="Add an email"
          error={form.formState.errors.address?.message}
          className="min-w-[200px] flex-1"
        >
          <Input type="email" placeholder="name@company.com" {...form.register('address')} />
        </Field>
        <Button type="submit" icon={<Plus />} loading={add.isPending} className="mt-[22px]">
          Add email
        </Button>
      </div>
      {error && <FormError>{error}</FormError>}
    </form>
  );
}

function EnablePush() {
  const add = useAddPushSubscription();
  const [availability, setAvailability] = useState<PushAvailability>(pushAvailability);
  const [working, setWorking] = useState(false);
  const blocked = availability !== 'ready';

  const enable = async () => {
    setWorking(true);
    try {
      const subscription = await subscribeThisDevice();
      if (!subscription) {
        setAvailability('denied');
        return;
      }
      await add.mutateAsync(subscription);
      toast.success(`Notifications enabled on ${subscription.label}`);
    } catch (e) {
      toast.error(problemMessage(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="grid gap-2 border-t border-line-2 px-4 py-3">
      <Button
        className="justify-self-start"
        icon={<BellRing />}
        disabled={blocked}
        loading={working}
        onClick={() => void enable()}
      >
        Enable notifications on this device
      </Button>
      {blocked && <FormError>{PUSH_MESSAGE[availability]}</FormError>}
    </div>
  );
}

export function ContactMethodsTab() {
  const methods = useContactMethods();
  const remove = useDeleteContactMethod();
  const [removing, setRemoving] = useState<ContactMethod>();

  if (methods.isPending) {
    return (
      <div className="grid gap-4">
        <PanelSkeleton lines={3} />
        <PanelSkeleton lines={2} />
      </div>
    );
  }
  if (methods.isError) {
    return <ProblemPanel error={methods.error} onRetry={() => void methods.refetch()} />;
  }

  const ofType = (type: ContactMethod['type']) => methods.data.filter((m) => m.type === type);
  const emails = ofType('email');
  const slack = ofType('slack');
  const push = ofType('push');
  const list = (
    rows: ContactMethod[],
    label: string,
    icon: ReactNode,
    status: (m: ContactMethod) => ReactNode,
  ) => (
    <ul aria-label={label} className="grid divide-y divide-line-2">
      {rows.map((m) => (
        <MethodRow
          key={m.id}
          method={m}
          icon={icon}
          status={status(m)}
          onDelete={() => setRemoving(m)}
        />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-4">
      <SectionPanel title="Email" description="Where email notifications go." flush>
        {emails.length ? (
          list(emails, 'Email addresses', <Mail />, (m) => (
            <Verified ok={m.verified} yes="Verified" no="Not verified: check your inbox" />
          ))
        ) : (
          <p className="px-4 py-3 text-ink-2">No email addresses yet.</p>
        )}
        <AddEmailForm />
      </SectionPanel>

      <SectionPanel title="Slack" description="Direct messages from the Firebell Slack app." flush>
        {slack.length ? (
          list(slack, 'Slack accounts', <MessageSquare />, () => <Verified ok yes="Linked" no="" />)
        ) : (
          <p className="px-4 py-3 text-ink-2">
            Not linked. Message the Firebell app in Slack to link your account.
          </p>
        )}
      </SectionPanel>

      <SectionPanel title="Push" description="Notifications on this browser or phone." flush>
        {push.length > 0 &&
          list(push, 'Devices', <Smartphone />, (m) => (
            <Verified ok={m.verified} yes="Enabled" no="Not confirmed" />
          ))}
        <EnablePush />
      </SectionPanel>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(undefined)}
        title={removing ? `Remove ${removing.address ?? removing.label}?` : ''}
        description="Firebell stops notifying you here. Check that your notification rules still reach you."
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.id, {
            onSuccess: () => {
              toast.success(`Removed ${removing.address ?? removing.label}`);
              setRemoving(undefined);
            },
            onError: (e) => toast.error(problemMessage(e)),
          });
        }}
      />
    </div>
  );
}
