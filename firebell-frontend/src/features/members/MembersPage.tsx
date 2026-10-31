import { Plus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router';
import { useMembers, useOrgId, useRole, useTeams } from '@/api/hooks';
import { NavTabs } from '@/components/NavTabs';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { InviteDialog } from './InviteDialog';
import { MembersTab } from './MembersTab';
import { TeamDialog, TeamsTab } from './TeamsTab';

export default function MembersPage() {
  const orgId = useOrgId();
  const { can } = useRole();
  const { pathname } = useLocation();
  const members = useMembers();
  const teams = useTeams();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const tab = pathname.endsWith('/teams') ? 'teams' : 'members';
  const isAdmin = can('admin');

  return (
    <>
      <PageHeader
        title="Teams & members"
        actions={
          isAdmin &&
          (tab === 'members' ? (
            <Button variant="primary" icon={<UserPlus />} onClick={() => setInviteOpen(true)}>
              Invite people
            </Button>
          ) : (
            <Button variant="primary" icon={<Plus />} onClick={() => setCreateOpen(true)}>
              New team
            </Button>
          ))
        }
      />
      <NavTabs
        label="Teams and members"
        active={tab}
        tabs={[
          {
            id: 'members',
            label: 'Members',
            to: `/orgs/${orgId}/members`,
            count: members.data?.length,
          },
          { id: 'teams', label: 'Teams', to: `/orgs/${orgId}/teams`, count: teams.data?.length },
        ]}
      />
      {tab === 'members' ? (
        <MembersTab onInvite={() => setInviteOpen(true)} />
      ) : (
        <TeamsTab onCreate={() => setCreateOpen(true)} />
      )}
      {isAdmin && <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />}
      <TeamDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
