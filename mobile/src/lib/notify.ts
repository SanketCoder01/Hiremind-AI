/**
 * Phone notifications.
 *  - Live (always on once allowed): when the server signals a new notification over Realtime and the app
 *    is in the background, a local notification is shown; in the foreground an in-app banner appears.
 *  - Push (app closed): Firebase Cloud Messaging. Turn on by adding google-services.json to
 *    android/app and VITE_FCM=1 to mobile/.env (see MOBILE_APP.md). The phone's token is sent to the
 *    server (POST /api/devices) and removed on logout.
 */
import { api } from './api';
import { isNative, platform } from './env';

export const FCM = import.meta.env.VITE_FCM === '1';
export type Perm = 'granted' | 'denied' | 'prompt' | 'unsupported';
const CHANNEL = 'hiremind';
let currentToken: string | null = null;
let listenersReady = false;

const mapPerm = (p: string): Perm => (p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt');

export async function getPermission(): Promise<Perm> {
  if (!isNative) return 'unsupported';
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return mapPerm((await LocalNotifications.checkPermissions()).display);
  } catch {
    return 'unsupported';
  }
}

let channelReady: Promise<void> | null = null;
/** Android drops notifications for a channel that does not exist, so make sure it does (once per launch). */
export function ensureChannel() {
  if (!channelReady) channelReady = createChannels();
  return channelReady;
}
async function createChannels() {
  if (platform !== 'android') return;
  const channel = { id: CHANNEL, name: 'Hiremind updates', description: 'Interviews, shortlist updates and messages', importance: 5 as const, visibility: 1 as const, vibration: true, lights: true, lightColor: '#1767F0' };
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.createChannel(channel);
  } catch {
    /* ignore */
  }
  if (FCM) {
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      await PushNotifications.createChannel(channel);
    } catch {
      /* ignore */
    }
  }
}

/** Ask the user (shows the system "Allow notifications?" dialog on Android 13+ / iOS). */
export async function requestPermission(): Promise<Perm> {
  if (!isNative) return 'unsupported';
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const r = mapPerm((await LocalNotifications.requestPermissions()).display);
    await ensureChannel();
    if (r === 'granted') await registerPush();
    return r;
  } catch {
    return 'unsupported';
  }
}

/** Register this phone for Firebase push (no-op unless FCM is set up). Safe to call on every launch. */
export async function registerPush() {
  if (!isNative || !FCM) return;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    let p = await PushNotifications.checkPermissions();
    if (p.receive !== 'granted') p = await PushNotifications.requestPermissions();
    if (p.receive !== 'granted') return;
    await ensureChannel();
    await PushNotifications.register();
  } catch (e) {
    console.warn('[push] register failed', e);
  }
}

/** Forget this phone on the server (called on logout). */
export async function unregisterPush() {
  if (!isNative || !FCM || !currentToken) return;
  const t = currentToken;
  currentToken = null;
  await api.del('/devices', { token: t }).catch(() => undefined);
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    await PushNotifications.unregister();
  } catch {
    /* ignore */
  }
}

export interface NotifHandlers {
  /** User tapped a notification. */
  onOpen: (data: Record<string, any>) => void;
  /** A push arrived while the app is open. */
  onForeground: (title: string, body: string, data: Record<string, any>) => void;
}
let handlers: NotifHandlers | null = null;

export async function initNotifications(h: NotifHandlers) {
  handlers = h;
  if (!isNative || listenersReady) return;
  listenersReady = true;
  await ensureChannel();
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.addListener('localNotificationActionPerformed', (a) => handlers?.onOpen((a.notification.extra as Record<string, any>) || {}));
  } catch {
    /* ignore */
  }
  if (!FCM) return;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    await PushNotifications.addListener('registration', (t) => {
      currentToken = t.value;
      api.post('/devices', { token: t.value, platform: platform === 'ios' ? 'ios' : 'android' }).catch(() => undefined);
    });
    await PushNotifications.addListener('registrationError', (e) => console.warn('[push] registration error', e));
    await PushNotifications.addListener('pushNotificationReceived', (n) => handlers?.onForeground(n.title || 'Hiremind', n.body || '', (n.data as Record<string, any>) || {}));
    await PushNotifications.addListener('pushNotificationActionPerformed', (a) => handlers?.onOpen((a.notification.data as Record<string, any>) || {}));
  } catch {
    /* ignore */
  }
}

/** Show a notification on the phone right now (used while the app runs in the background). */
export async function showLocal(title: string, body: string, data: Record<string, any> = {}, id?: number) {
  if (!isNative) return;
  try {
    await ensureChannel();
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.schedule({
      notifications: [{ id: id ?? Math.floor(Math.random() * 2_000_000_000), title, body, largeBody: body, extra: data, channelId: CHANNEL, smallIcon: 'ic_stat_hiremind', iconColor: '#1767F0', autoCancel: true }],
    });
  } catch {
    /* ignore */
  }
}

/** Stable notification id for a key (e.g. one per chat, so new messages replace the old popup). */
export function idFor(key: string) {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0;
  return Math.abs(h) % 2_000_000_000;
}

/** Remove a shown popup (e.g. when the user opens that chat). */
export async function clearLocal(key: string) {
  if (!isNative) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.removeDeliveredNotifications({ notifications: [{ id: idFor(key), title: '', body: '' }] });
  } catch {
    /* ignore */
  }
}
