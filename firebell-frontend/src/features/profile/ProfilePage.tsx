import { useSearchParams } from 'react-router';
import { useMe } from '@/api/hooks';
import { NavTabs } from '@/components/NavTabs';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { PanelSkeleton } from '@/components/ui/skeleton';
import { ContactMethodsTab } from './ContactMethodsTab';
import { NotificationRulesTab } from './NotificationRulesTab';
import { ProfileTab } from './ProfileTab';
import { SecurityTab } from './SecurityTab';
import { SessionsTab } from './SessionsTab';

const TABS = [
  { id: 'profile', label: 'Profile', to: '?tab=profile' },
  { id: 'contact', label: 'Contact methods', to: '?tab=contact' },
  { id: 'rules', label: 'Notification rules', to: '?tab=rules' },
  { id: 'security', label: 'Security', to: '?tab=security' },
  { id: 'sessions', label: 'Sessions', to: '?tab=sessions' },
];

export default function ProfilePage() {
  const [params] = useSearchParams();
  const me = useMe();
  const requested = params.get('tab');
  const tab = TABS.some((t) => t.id === requested) ? requested! : 'profile';

  return (
    <div className="max-w-[760px]">
      <PageHeader title="Profile" />
      <NavTabs label="Profile sections" tabs={TABS} active={tab} />
      {me.isPending && <PanelSkeleton />}
      {me.isError && <ProblemPanel error={me.error} onRetry={() => void me.refetch()} />}
      {me.data && (
        <>
          {tab === 'profile' && <ProfileTab me={me.data} />}
          {tab === 'contact' && <ContactMethodsTab />}
          {tab === 'rules' && <NotificationRulesTab />}
          {tab === 'security' && <SecurityTab me={me.data} />}
          {tab === 'sessions' && <SessionsTab />}
        </>
      )}
    </div>
  );
}
