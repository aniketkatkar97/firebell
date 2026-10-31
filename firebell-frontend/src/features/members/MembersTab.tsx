import { CircleAlert, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  useCancelInvitation,
  useInvitations,
  useMe,
  useMembers,
  useRemoveMember,
  useResendInvitation,
  useRole,
  useUpdateMember,
} from '@/api/hooks';
import { toProblem } from '@/api/problem';
import { roleAtLeast, type Invitation, type Member, type Role } from '@/api/types';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { FormError } from '@/components/ui/field';
import { Select } from '@/components/ui/form-controls';
import { Tooltip } from '@/components/ui/menu';
import { TableSkeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';
import { formatDate } from '@/lib/time';
import { ROLE_LABEL, roleOptions } from './roles';

type ServerError = { what: string; title: string; detail?: string };

function ErrorBanner({ error, onDismiss }: { error: ServerError; onDismiss: () => void }) {
  return (
    <div
      role="alert"
      className="mb-3 flex items-start gap-2 rounded-md border border-brand bg-brand-soft px-3 py-2"
    >
      <CircleAlert className="mt-0.5 text-brand-ink" aria-hidden />
      <div className="min-w-0 flex-1 text-ink">
        <p className="font-semibold">{error.what}</p>
        <p className="text-sm text-ink-2">
          {error.title}. {error.detail}
        </p>
      </div>
      <Button variant="ghost" size="icon-compact" aria-label="Dismiss" onClick={onDismiss}>
        <X />
      </Button>
    </div>
  );
}

function Tag({ children }: { children: string }) {
  return (
    <span className="rounded-xs bg-surface-2 px-1.5 py-px text-xs font-normal text-ink-2 ring-1 ring-line">
      {children}
    </span>
  );
}

function PendingInvitations() {
  const invitations = useInvitations();
  const cancel = useCancelInvitation();
  const resend = useResendInvitation();

  const columns = useMemo<Column<Invitation>[]>(
    () => [
      { id: 'email', header: 'Email', primary: true, cell: (i) => i.email },
      { id: 'role', header: 'Role', width: '110px', cell: (i) => ROLE_LABEL[i.role] },
      { id: 'by', header: 'Invited by', width: '170px', cell: (i) => i.invitedBy.name },
      {
        id: 'expires',
        header: 'Expires',
        width: '130px',
        cell: (i) => <span className="mono text-sm">{formatDate(i.expiresAt)}</span>,
      },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        width: '180px',
        align: 'right',
        cell: (i) => (
          <span className="inline-flex gap-1">
            <Button
              size="compact"
              aria-label={`Resend invitation to ${i.email}`}
              disabled={resend.isPending}
              onClick={() =>
                resend.mutate(
                  { id: i.id, email: i.email, role: i.role },
                  {
                    onSuccess: () => toast.success(`Invitation resent to ${i.email}`),
                    onError: (e) =>
                      toast.error(
                        `The old invitation to ${i.email} may be cancelled. Invite them again. ${problemMessage(e)}`,
                      ),
                  },
                )
              }
            >
              Resend
            </Button>
            <Button
              size="compact"
              variant="ghost"
              aria-label={`Cancel invitation to ${i.email}`}
              disabled={cancel.isPending}
              onClick={() =>
                cancel.mutate(i.id, {
                  onSuccess: () => toast.success(`Invitation to ${i.email} cancelled`),
                  onError: (e) => toast.error(problemMessage(e)),
                })
              }
            >
              Cancel
            </Button>
          </span>
        ),
      },
    ],
    [cancel, resend],
  );

  const rows = invitations.data ?? [];
  return (
    <section className="mt-6" aria-labelledby="pending-invitations">
      <h2 id="pending-invitations" className="mb-2 font-semibold">
        Pending invitations
        {rows.length > 0 && <span className="mono ml-1.5 text-sm text-ink-3">{rows.length}</span>}
      </h2>
      {invitations.isPending && <TableSkeleton rows={2} label="Loading invitations" />}
      {invitations.isError && (
        <ProblemPanel error={invitations.error} onRetry={() => void invitations.refetch()} />
      )}
      {invitations.isSuccess &&
        (rows.length ? (
          <DataTable
            ariaLabel="Pending invitations"
            columns={columns}
            data={rows}
            getRowId={(i) => i.id}
          />
        ) : (
          <p className="rounded-md border border-line bg-surface px-4 py-3 text-ink-2">
            No invitations are waiting for a reply.
          </p>
        ))}
    </section>
  );
}

export function MembersTab({ onInvite }: { onInvite: () => void }) {
  const { data: me } = useMe();
  const { role: myRole, can } = useRole();
  const members = useMembers();
  const update = useUpdateMember();
  const remove = useRemoveMember();
  const [error, setError] = useState<ServerError>();
  const [removing, setRemoving] = useState<Member>();
  const [removeError, setRemoveError] = useState<string>();
  const isAdmin = can('admin');
  const owners = members.data?.filter((m) => m.role === 'owner').length ?? 0;

  const columns = useMemo<Column<Member>[]>(() => {
    const changeRole = (m: Member, role: Role) => {
      setError(undefined);
      update.mutate(
        { userId: m.user.id, role },
        {
          onSuccess: () => toast.success(`${m.user.name} is now ${ROLE_LABEL[role].toLowerCase()}`),
          onError: (e) => {
            const p = toProblem(e);
            setError({
              what: `${m.user.name} is still ${ROLE_LABEL[m.role].toLowerCase()}`,
              title: p.title,
              detail: p.detail,
            });
          },
        },
      );
    };
    const isLastOwner = (m: Member) => m.role === 'owner' && owners === 1;

    const base: Column<Member>[] = [
      {
        id: 'name',
        header: 'Name',
        primary: true,
        cell: (m) => (
          <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
            <Avatar user={m.user} decorative />
            <span className="min-w-0 truncate">{m.user.name}</span>
            {m.user.id === me?.id && <Tag>You</Tag>}
            {isLastOwner(m) && <Tag>Last owner</Tag>}
          </span>
        ),
      },
      {
        id: 'email',
        header: 'Email',
        cell: (m) => <span className="break-all">{m.user.email}</span>,
      },
      {
        id: 'role',
        header: 'Role',
        width: '160px',
        cell: (m) => {
          if (!isAdmin) return ROLE_LABEL[m.role];
          const select = (
            <Select
              aria-label={`Role of ${m.user.name}`}
              value={m.role}
              disabled={!roleAtLeast(myRole, m.role) || update.isPending}
              options={roleOptions(myRole)}
              className="w-[130px] text-left"
              onValueChange={(role) => changeRole(m, role as Role)}
            />
          );
          return roleAtLeast(myRole, m.role) ? (
            select
          ) : (
            <Tooltip content={`Only an ${ROLE_LABEL[m.role].toLowerCase()} can change this role.`}>
              <span tabIndex={0} className="inline-block">
                {select}
              </span>
            </Tooltip>
          );
        },
      },
      {
        id: 'joined',
        header: 'Joined',
        width: '130px',
        cell: (m) => <span className="mono text-sm">{formatDate(m.joinedAt)}</span>,
      },
    ];
    if (!isAdmin) return base;
    return [
      ...base,
      {
        id: 'remove',
        header: <span className="sr-only">Remove</span>,
        width: '52px',
        align: 'right',
        cell: (m) => {
          const reason = isLastOwner(m)
            ? 'The last owner can’t be removed. Make someone else an owner first.'
            : m.user.id === me?.id
              ? 'You can’t remove yourself. Ask another admin.'
              : !roleAtLeast(myRole, m.role)
                ? `Only an ${ROLE_LABEL[m.role].toLowerCase()} can remove this member.`
                : null;
          const button = (
            <Button
              variant="ghost"
              size="icon-compact"
              aria-label={`Remove ${m.user.name}`}
              disabled={!!reason}
              onClick={() => {
                setRemoveError(undefined);
                setRemoving(m);
              }}
            >
              <Trash2 />
            </Button>
          );
          return reason ? (
            <Tooltip content={reason}>
              <span tabIndex={0} className="inline-block">
                {button}
              </span>
            </Tooltip>
          ) : (
            button
          );
        },
      },
    ];
  }, [isAdmin, me?.id, myRole, owners, update]);

  if (members.isPending) return <TableSkeleton rows={6} label="Loading members" />;
  if (members.isError) {
    return <ProblemPanel error={members.error} onRetry={() => void members.refetch()} />;
  }

  return (
    <>
      {error && <ErrorBanner error={error} onDismiss={() => setError(undefined)} />}
      <p className="mb-3 max-w-[70ch] text-sm text-ink-2">
        {isAdmin
          ? `You can assign roles up to ${ROLE_LABEL[myRole ?? 'admin'].toLowerCase()}. Every organization keeps at least one owner.`
          : 'Only admins and owners can change roles or invite people.'}
      </p>
      {members.data.length ? (
        <DataTable
          ariaLabel="Members"
          columns={columns}
          data={members.data}
          getRowId={(m) => m.user.id}
        />
      ) : (
        <EmptyState
          action={
            isAdmin ? (
              <Button variant="primary" onClick={onInvite}>
                Invite people
              </Button>
            ) : undefined
          }
        >
          People who join this organization appear here.
        </EmptyState>
      )}

      {isAdmin && <PendingInvitations />}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(undefined)}
        title={removing ? `Remove ${removing.user.name}?` : ''}
        description="They lose access to this organization right away, and stop being paged by its schedules."
        confirmLabel="Remove member"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.user.id, {
            onSuccess: () => {
              toast.success(`${removing.user.name} removed`);
              setRemoving(undefined);
            },
            onError: (e) => setRemoveError(problemMessage(e)),
          });
        }}
      >
        {removeError && <FormError>{removeError}</FormError>}
      </ConfirmDialog>
    </>
  );
}
