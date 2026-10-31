import { useConfirmSubscription } from '@/api/hooks';
import { SubscriptionResult } from './SubscriptionResult';

export default function SubscriptionConfirmPage() {
  const mutation = useConfirmSubscription();
  return (
    <SubscriptionResult
      mutation={mutation}
      loading="Confirming your subscription"
      success="You're subscribed"
      successDetail="We'll email you when an incident affects this status page. Every email has an unsubscribe link."
    />
  );
}
