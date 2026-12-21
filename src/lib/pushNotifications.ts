import { apiFetch } from './api';

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isLocalNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isLocalNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return !isStandalone;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeToDeviceNotifications(): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  error?: string;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      permission: getNotificationPermission(),
      error: isIosSafariNotStandalone()
        ? 'On iPhone/iPad, tap Share → Add to Home Screen first, then open InkPress&Co to enable alerts.'
        : 'This browser does not support push notifications.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      error:
        permission === 'denied'
          ? 'Notifications are blocked in your browser settings. Allow notifications for this site to turn them on.'
          : 'Notification permission was dismissed.',
    };
  }

  try {
    const reg = await getSwRegistration();
    await navigator.serviceWorker.ready;

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      const { publicKey } = await apiFetch<{ publicKey: string }>('/api/push/public-key');
      if (!publicKey) {
        return { ok: false, permission, error: 'Push notifications are temporarily unavailable.' };
      }
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, permission, error: 'Unable to read push subscription keys.' };
    }

    await apiFetch('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      }),
    });

    return { ok: true, permission: 'granted' };
  } catch (err: any) {
    return {
      ok: false,
      permission: getNotificationPermission(),
      error: err?.message || 'Unable to enable device notifications right now.',
    };
  }
}

export async function unsubscribeFromDeviceNotifications(): Promise<void> {
  if (!isPushSupported()) return;
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    try {
      await apiFetch('/api/push/subscribe', {
        method: 'DELETE',
        body: JSON.stringify({ endpoint }),
      });
    } catch {
      // Ignore network/auth error during cleanup
    }
    await sub.unsubscribe();
  } catch {
    // Ignore browser cleanup error
  }
}

export async function syncExistingPushSubscription(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return;
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;
    await apiFetch('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      }),
    });
  } catch {
    // Non-critical background sync
  }
}

export async function sendTestDeviceNotification(): Promise<{ sent: number; failed: number }> {
  return apiFetch<{ sent: number; failed: number }>('/api/push/test', { method: 'POST' });
}

export async function showLocalDeviceNotification(input: {
  title: string;
  body: string;
  url: string;
  tag: string;
}): Promise<void> {
  if (!isLocalNotificationSupported() || Notification.permission !== 'granted') return;
  const safeUrl = input.url.startsWith('/') && !input.url.startsWith('//') ? input.url : '/';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (reg) {
        await reg.showNotification(input.title, {
          body: input.body,
          icon: '/favicon.ico',
          badge: '/favicon.ico',
          tag: input.tag,
          data: { url: safeUrl },
        });
        return;
      }
    }
    const notif = new Notification(input.title, {
      body: input.body,
      icon: '/favicon.ico',
      tag: input.tag,
    });
    notif.onclick = () => {
      window.focus();
      window.location.assign(safeUrl);
      notif.close();
    };
  } catch {
    // Silently ignore browsers that restrict foreground Notification constructor
  }
}
