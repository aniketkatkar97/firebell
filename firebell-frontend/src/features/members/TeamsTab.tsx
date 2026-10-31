import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  useCreateTeam,
  useDeleteTeam,
  useMembers,
  useRole,
  useTeams,
  useUpdateTeam,
} from '@/api/hooks';
import { isProblem } from '@/api/problem';
import type { Team } from '@/api/types';
import { AvatarStack } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { MultiCombobox } from '@/components/ui/combobox';
import {
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
} from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PanelSkeleton } from '@/components/ui/skeleton';
import { joinNames, plural } from '@/lib/format';
import { applyProblem, problemMessage } from '@/lib/forms';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a team name.'),
  memberIds: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

/** `team` undefined means create. */
export function TeamDialog({
  open,
  team,
  onOpenChange,
}: {
  open: boolean;
  team?: Team;
  onOpenChange: (open: boolean) => void;
}) {
  const members = useMembers();
  const create = useCreateTeam();
  const update = useUpdateTeam();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: '', memberIds: [] },
  });
  const errors = form.formState.errors;

  useEffect(() => {
    if (open) {
      form.reset({ name: team?.name ?? '', memberIds: team?.members.map((m) => m.id) ?? [] });
      setError(undefined);
    }
  }, [open, team, form]);

  const onFailure = (e: unknown) =>
    setError(applyProblem(e, form.setError, ['name', 'memberIds']) ?? undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={team ? `Edit ${team.name}` : 'New team'}>
        <form
          className="grid gap-3"
          noValidate
          onSubmit={form.handleSubmit((values) => {
            setError(undefined);
            if (team) {
              update.mutate(
                { id: team.id, ...values },
                {
                  onSuccess: () => {
                    toast.success(`${values.name} updated`);
                    onOpenChange(false);
                  },
                  onError: onFailure,
                },
              );
            } else {
              create.mutate(values, {
                onSuccess: () => {
                  toast.success(`${values.name} created`);
                  onOpenChange(false);
                },
                onError: onFailure,
              });
            }
          })}
        >
          <Field label="Name" error={errors.name?.message}>
            <Input autoFocus {...form.register('name')} />
          </Field>
          <Controller
            control={form.control}
            name="memberIds"
            render={({ field }) => (
              <Field label="Members" helper="Anyone in this organization.">
                <MultiCombobox
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Choose members"
                  options={(members.data ?? []).map((m) => ({
                    value: m.user.id,
                    label: m.user.name,
                  }))}
                />
              </Field>
            )}
          />
          {error && <FormError>{error}</FormError>}
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending || update.isPending}>
              {team ? 'Save team' : 'Create team'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TeamsTab({ onCreate }: { onCreate: () => void }) {
  const teams = useTeams();
  const { can } = useRole();
  const remove = useDeleteTeam();
  const [editing, setEditing] = useState<Team>();
  const [deleting, setDeleting] = useState<Team>();
  const [deleteError, setDeleteError] = useState<string>();
  const isAdmin = can('admin');

  if (teams.isPending) {
    return (
      <div
        role="status"
        aria-label="Loading teams"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <PanelSkeleton lines={3} />
        <PanelSkeleton lines={3} />
      </div>
    );
  }
  if (teams.isError) {
    return <ProblemPanel error={teams.error} onRetry={() => void teams.refetch()} />;
  }
  if (!teams.data.length) {
    return (
      <EmptyState
        action={
          isAdmin ? (
            <Button variant="primary" onClick={onCreate}>
              New team
            </Button>
          ) : undefined
        }
      >
        Teams group people, so services and escalation policies can point at them.
      </EmptyState>
    );
  }

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {teams.data.map((team) => (
          <li
            key={team.id}
            className="flex min-w-0 flex-col gap-3 rounded-md border border-line bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-semibold">{team.name}</h2>
                <p className="text-sm text-ink-3">{plural(team.members.length, 'member')}</p>
              </div>
              {isAdmin && (
                <div className="-mt-1 -mr-1 flex gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon-compact"
                    aria-label={`Edit ${team.name}`}
                    onClick={() => setEditing(team)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-compact"
                    aria-label={`Delete ${team.name}`}
                    onClick={() => {
                      setDeleteError(undefined);
                      setDeleting(team);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </div>
            {team.members.length > 0 ? (
              <div className="grid gap-2">
                <AvatarStack users={team.members} max={6} />
                <p className="text-sm text-ink-2">{joinNames(team.members.map((m) => m.name))}</p>
              </div>
            ) : (
              <p className="text-sm text-ink-3">Nobody is on this team yet.</p>
            )}
          </li>
        ))}
      </ul>

      <TeamDialog
        open={!!editing}
        team={editing}
        onOpenChange={(o) => !o && setEditing(undefined)}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title={deleting ? `Delete ${deleting.name}?` : ''}
        description="Its members stay in the organization. This can't be undone."
        confirmLabel="Delete team"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          setDeleteError(undefined);
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(`${deleting.name} deleted`);
              setDeleting(undefined);
            },
            onError: (e) =>
              setDeleteError(
                isProblem(e, 'in-use')
                  ? `${deleting.name} is still used by a service or escalation policy, so it can't be deleted. ${problemMessage(e)}`
                  : problemMessage(e),
              ),
          });
        }}
      >
        {deleteError && <FormError>{deleteError}</FormError>}
      </ConfirmDialog>
    </>
  );
}
