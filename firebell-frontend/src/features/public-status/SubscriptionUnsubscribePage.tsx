import { useUnsubscribe } from '@/api/hooks';
import { SubscriptionResult } from './SubscriptionResult';

export default function SubscriptionUnsubscribePage() {
  const mutation = useUnsubscribe();
  return (
    <SubscriptionResult
      mutation={mutation}
      loading="Unsubscribing you"
      success="You're unsubscribed"
      successDetail="You won't get any more emails from this status page."
    />
  );
}
