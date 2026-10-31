import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useInvitations, useInvite, useMembers, useRole } from '@/api/hooks';
import { roleSchema } from '@/api/schemas';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Select } from '@/components/ui/form-controls';
import { joinNames, plural } from '@/lib/format';
import { problemMessage } from '@/lib/forms';
import { EmailTagInput, isValidEmail } from './EmailTagInput';
import { ROLE_DESCRIPTION, ROLE_LABEL, roleOptions } from './roles';

const schema = z.object({
  emails: z
    .array(z.string())
    .min(1, 'Add at least one email.')
    .refine((list) => list.every(isValidEmail), 'Fix or remove the flagged addresses.'),
  role: roleSchema,
});
type Values = z.infer<typeof schema>;

export function InviteDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { role: myRole } = useRole();
  const invite = useInvite();
  const members = useMembers();
  const invitations = useInvitations();
  const [rejected, setRejected] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { emails: [], role: 'responder' },
  });
  const errors = form.formState.errors;
  const role = form.watch('role');

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      form.reset();
      setRejected([]);
      setError(undefined);
    }
  };

  const submit = form.handleSubmit(async ({ emails, role: inviteRole }) => {
    setError(undefined);
    const known = new Set([
      ...(members.data ?? []).map((m) => m.user.email?.toLowerCase()),
      ...(invitations.data ?? []).map((i) => i.email.toLowerCase()),
    ]);
    const taken = emails.filter((e) => known.has(e));
    if (taken.length) {
      setRejected(taken);
      setError(
        `${joinNames(taken)} already ${taken.length === 1 ? 'has' : 'have'} access or an invitation.`,
      );
      return;
    }
    setSubmitting(true);
    const results = await Promise.allSettled(
      emails.map((email) => invite.mutateAsync({ email, role: inviteRole })),
    );
    setSubmitting(false);
    const failed = emails.filter((_, i) => results[i]?.status === 'rejected');
    const sent = emails.filter((e) => !failed.includes(e));
    if (sent.length) {
      toast.success(
        sent.length === 1
          ? `Invited ${sent[0]} as ${ROLE_LABEL[inviteRole].toLowerCase()}`
          : `Invited ${plural(sent.length, 'person', 'people')} as ${ROLE_LABEL[inviteRole].toLowerCase()}`,
      );
    }
    if (!failed.length) {
      close(false);
      return;
    }
    // Keep only what failed, so trying again can't send a second copy to the rest.
    const firstFailure = results.find((r) => r.status === 'rejected');
    form.setValue('emails', failed);
    setRejected(failed);
    setError(
      `Couldn't invite ${joinNames(failed)}. ${firstFailure ? problemMessage(firstFailure.reason) : ''}`,
    );
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        title="Invite people"
        description="They get an email with a link that's valid for 7 days."
      >
        <form className="grid gap-3" noValidate onSubmit={(e) => void submit(e)}>
          <Controller
            control={form.control}
            name="emails"
            render={({ field }) => (
              <Field
                label="Emails"
                helper="Separate addresses with a comma or a space, or paste a list."
                error={errors.emails?.message}
              >
                <EmailTagInput
                  value={field.value}
                  invalidEmails={rejected}
                  onChange={(next) => {
                    field.onChange(next);
                    setRejected((r) => r.filter((e) => next.includes(e)));
                    if (errors.emails) form.clearErrors('emails');
                  }}
                />
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="role"
            render={({ field }) => (
              <Field label="Role" helper={ROLE_DESCRIPTION[role]} error={errors.role?.message}>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  options={roleOptions(myRole)}
                />
              </Field>
            )}
          />
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={submitting}>
              Send invitations
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
