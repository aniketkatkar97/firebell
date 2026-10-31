import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck, Download, ShieldOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useForgotPassword,
  useTwoFactorDisable,
  useTwoFactorEnable,
  useTwoFactorSetup,
} from '@/api/hooks';
import type { Me } from '@/api/types';
import { CopyButton } from '@/components/CopyButton';
import { CopyField } from '@/components/CopyField';
import { OneTimeSecret } from '@/components/OneTimeSecret';
import { SectionPanel } from '@/components/SectionPanel';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyProblem, problemMessage } from '@/lib/forms';

const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.') });
type CodeValues = z.infer<typeof codeSchema>;

function downloadRecoveryCodes(codes: string[], email: string) {
  const text = [`Firebell recovery codes for ${email}`, '', ...codes, ''].join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'firebell-recovery-codes.txt';
  a.click();
  URL.revokeObjectURL(url);
}

function RecoveryCodes({
  codes,
  email,
  onDone,
}: {
  codes: string[];
  email: string;
  onDone: () => void;
}) {
  return (
    <OneTimeSecret onDone={onDone}>
      <p className="text-sm text-ink-2">
        Each code logs you in once if you lose your authenticator. Keep them somewhere safe.
      </p>
      <ul
        aria-label="Recovery codes"
        className="mono grid grid-cols-2 gap-x-4 gap-y-1 rounded-sm border border-line bg-sunken px-3 py-2.5 text-sm"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={codes.join('\n')} label="Copy codes" showLabel />
        <Button
          size="compact"
          icon={<Download />}
          onClick={() => downloadRecoveryCodes(codes, email)}
        >
          Download as text
        </Button>
      </div>
    </OneTimeSecret>
  );
}

function secretFrom(otpauthUrl: string): string {
  try {
    return new URL(otpauthUrl).searchParams.get('secret') ?? '';
  } catch {
    return '';
  }
}

/**
 * `qrSvg` comes from the server, so it renders as an image: an <img> can't run scripts in it. The
 * white background is part of the code, in both themes, so that scanners can read it.
 */
function QrCode({ svg }: { svg: string }) {
  return (
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt="QR code for your authenticator app"
      width={168}
      height={168}
      className="size-[168px] rounded-sm border border-line bg-[white] p-2"
    />
  );
}

function CodeField({
  form,
  label,
}: {
  form: ReturnType<typeof useForm<CodeValues>>;
  label: string;
}) {
  return (
    <Field label={label} error={form.formState.errors.code?.message}>
      <Input
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        className="mono w-[120px]"
        {...form.register('code')}
      />
    </Field>
  );
}

function EnableDialog({
  open,
  onOpenChange,
  email,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
}) {
  const setup = useTwoFactorSetup();
  const enable = useTwoFactorEnable();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
  const [error, setError] = useState<string>();
  const form = useForm<CodeValues>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
  });

  const { mutate: startSetup } = setup;
  useEffect(() => {
    if (open) startSetup();
  }, [open, startSetup]);

  const reset = () => {
    setRecoveryCodes(undefined);
    setError(undefined);
    form.reset();
    setup.reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Recovery codes never come back, so they can only be left through "I've saved these".
        if (recoveryCodes) return;
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent
        hideClose={!!recoveryCodes}
        title={recoveryCodes ? 'Save your recovery codes' : 'Set up two-factor authentication'}
        description={
          recoveryCodes
            ? undefined
            : 'Scan the code with an authenticator app, then enter the 6 digits it shows.'
        }
      >
        {recoveryCodes ? (
          <RecoveryCodes
            codes={recoveryCodes}
            email={email}
            onDone={() => {
              onOpenChange(false);
              reset();
              toast.success('Two-factor authentication is on');
            }}
          />
        ) : setup.isError ? (
          <FormError>{problemMessage(setup.error)}</FormError>
        ) : setup.data ? (
          <form
            className="grid gap-3"
            noValidate
            onSubmit={form.handleSubmit(({ code }) => {
              setError(undefined);
              enable.mutate(code, {
                onSuccess: (r) => setRecoveryCodes(r.recoveryCodes),
                onError: (e) => setError(applyProblem(e, form.setError, ['code']) ?? undefined),
              });
            })}
          >
            <div className="flex flex-wrap items-start gap-4">
              <QrCode svg={setup.data.qrSvg} />
              <div className="grid min-w-0 flex-1 basis-[200px] gap-3">
                <CopyField
                  label="Can't scan? Enter this key"
                  value={secretFrom(setup.data.otpauthUrl)}
                />
                <CodeField form={form} label="Authentication code" />
              </div>
            </div>
            {error && <FormError>{error}</FormError>}
            <DialogFooter>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button type="submit" variant="primary" loading={enable.isPending}>
                Turn on
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <p role="status" className="text-ink-2">
            Preparing your code…
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DisableDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const disable = useTwoFactorDisable();
  const [error, setError] = useState<string>();
  const form = useForm<CodeValues>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: '' },
  });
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
        title="Turn off two-factor authentication?"
        description="Logging in will only need your password. Your recovery codes stop working."
      >
        <form
          className="grid gap-3"
          noValidate
          onSubmit={form.handleSubmit(({ code }) => {
            setError(undefined);
            disable.mutate(code, {
              onSuccess: () => {
                onOpenChange(false);
                form.reset();
                toast.success('Two-factor authentication is off');
              },
              onError: (e) => setError(applyProblem(e, form.setError, ['code']) ?? undefined),
            });
          })}
        >
          <CodeField form={form} label="Authentication code" />
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="destructive" loading={disable.isPending}>
              Turn off
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SecurityTab({ me }: { me: Me }) {
  const forgot = useForgotPassword();
  const [enableOpen, setEnableOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);

  return (
    <div className="grid gap-4">
      <SectionPanel
        title="Password"
        description={`Changing it works through a reset link sent to ${me.email}.`}
        actions={
          <Button
            loading={forgot.isPending}
            onClick={() =>
              forgot.mutate(me.email, {
                onSuccess: () => toast.success(`Reset link sent to ${me.email}`),
                onError: (e) => toast.error(problemMessage(e)),
              })
            }
          >
            Send reset link
          </Button>
        }
      />
      <SectionPanel
        title="Two-factor authentication"
        description={
          me.twoFactor ? (
            <span className="inline-flex items-center gap-1.5 text-ink">
              <CircleCheck className="size-3.5 text-ok" aria-hidden />
              On. Logging in asks for a code from your authenticator app.
            </span>
          ) : (
            'Off. Add a code from an authenticator app to your login.'
          )
        }
        actions={
          me.twoFactor ? (
            <Button variant="destructive" icon={<ShieldOff />} onClick={() => setDisableOpen(true)}>
              Turn off
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setEnableOpen(true)}>
              Set up two-factor
            </Button>
          )
        }
      />
      <EnableDialog open={enableOpen} onOpenChange={setEnableOpen} email={me.email} />
      <DisableDialog open={disableOpen} onOpenChange={setDisableOpen} />
    </div>
  );
}
