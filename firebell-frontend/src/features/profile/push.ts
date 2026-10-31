// Enabling push on this device. The server side is `useAddPushSubscription`.

const isMock = import.meta.env.VITE_API_MOCKS === 'true';
const VAPID_KEY: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

export type PushAvailability = 'ready' | 'unsupported' | 'denied' | 'missing-key';

export function pushAvailability(): PushAvailability {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (!isMock && (!('serviceWorker' in navigator) || !('PushManager' in window))) {
    return 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  if (!isMock && !VAPID_KEY) return 'missing-key';
  return 'ready';
}

export const PUSH_MESSAGE: Record<Exclude<PushAvailability, 'ready'>, string> = {
  unsupported:
    "This browser can't receive push notifications. On iPhone, add Firebell to your home screen first.",
  denied:
    'Notifications are blocked for this site. Allow them in your browser settings, then try again.',
  'missing-key': 'Push is not set up on this server: VITE_VAPID_PUBLIC_KEY is missing.',
};

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** "Chrome on Windows". Only a label for the contact method list. */
export function deviceLabel(ua = navigator.userAgent): string {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Android/.test(ua)
        ? 'Android'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'this device';
  return `${browser} on ${os}`;
}

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  label: string;
};

/**
 * Asks for permission and subscribes this device. Returns null if permission is refused.
 *
 * Mock mode registers no service worker and fakes the subscription. MSW's worker at
 * /mockServiceWorker.js already controls `/`, so registering /sw.js there would replace it and
 * break every mocked request, and the mock has no push service to subscribe to anyway.
 */
export async function subscribeThisDevice(): Promise<PushSubscriptionInput | null> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;
  const label = deviceLabel();

  if (isMock) {
    return {
      endpoint: `https://push.mock.firebell.test/${crypto.randomUUID()}`,
      keys: { p256dh: 'mock-p256dh', auth: 'mock-auth' },
      label,
    };
  }

  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(VAPID_KEY),
    }));
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    label,
  };
}
