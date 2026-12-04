/**
 * Browser (system) notifications.
 * When the user allows it, every new Hiremind notification — interview invitations and schedules,
 * shortlist / selection updates, new messages — also appears as a system notification, so it is seen
 * even when the Hiremind tab is in the background or minimised. Notifications arrive through the
 * same Supabase Realtime feed the dashboard uses (with polling fallback).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, X } from 'lucide-react';
import { api } from './api';
import { useAuth } from './auth';
import { useLiveEvent } from './realtime';
import type { Role } from './types';
import { isNative } from './native';

const PREF_KEY = 'hiremind-desktop-notify';
const DISMISS_KEY = 'hiremind-desktop-notify-prompt';

type Perm = NotificationPermission | 'unsupported';
const store = (k: string, v?: string) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {
    /* storage unavailable */
  }
  return null;
};

export const notifySupported = () => !isNative && typeof window !== 'undefined' && 'Notification' in window;
const readPerm = (): Perm => (notifySupported() ? Notification.permission : 'unsupported');

// Tiny external store so every component sees permission / preference changes at once.
const subs = new Set<() => void>();
const changed = () => subs.forEach((s) => s());
const snapshot = () => `${readPerm()}|${store(PREF_KEY) !== 'off'}`;

export function useDesktopNotify() {
  const snap = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    snapshot,
    () => 'unsupported|false'
  );
  const [permission, pref] = snap.split('|') as [Perm, string];
  return {
    permission,
    /** True when system notifications will be shown. */
    enabled: permission === 'granted' && pref === 'true',
    async enable() {
      if (!notifySupported()) return 'unsupported' as Perm;
      const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
      store(PREF_KEY, 'on');
      if (p === 'granted') await registerWorker();
      changed();
      return p as Perm;
    },
    disable() {
      store(PREF_KEY, 'off');
      changed();
    },
    test: () => show({ id: 'hiremind-test', title: 'Notifications are on', body: 'You will see interview, status and message updates here.', url: location.pathname }),
  };
}

let swReg: Promise<ServiceWorkerRegistration | null> | null = null;
function registerWorker() {
  if (!swReg) swReg = !isNative && 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').catch(() => null) : Promise.resolve(null);
  return swReg;
}

async function show(n: { id: string; title: string; body: string; url: string }) {
  if (readPerm() !== 'granted') return;
  const opts: NotificationOptions = { body: n.body, tag: n.id, icon: '/favicon.svg', badge: '/favicon.svg', data: { url: n.url } };
  const reg = await registerWorker();
  if (reg) {
    try {
      await reg.showNotification(n.title, opts);
      return;
    } catch {
      /* fall back to the page-level API */
    }
  }
  try {
    const note = new Notification(n.title, opts);
    note.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent('hiremind:navigate', { detail: n.url }));
      note.close();
    };
  } catch {
    /* some mobile browsers only allow service-worker notifications */
  }
}

interface Note {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

/** Where clicking a notification should take the user. */
export function notificationUrl(n: Pick<Note, 'data'>, role: Role) {
  const d = n.data || {};
  if (d.conversationId) return `/${role}/messages/${d.conversationId}`;
  if (role === 'candidate' && d.matchId) return `/candidate/applications/${d.matchId}`;
  return `/${role}/notifications`;
}

/** Mounted once inside the dashboard: turns new notifications into system notifications. */
export function DesktopNotifier() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { enabled } = useDesktopNotify();
  // Ids already announced (or that existed before this tab first opened) are never re-announced.
  // Kept per tab in sessionStorage, so a page reload still announces anything that arrived meanwhile.
  const shown = useRef<Set<string> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const SEEN_KEY = `hiremind-notified-${user?.id}`;
  const save = () => {
    try {
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...shown.current!].slice(-300)));
    } catch {
      /* ignore */
    }
  };

  const announce = async () => {
    if (!user || !shown.current) return;
    try {
      const { notifications } = await api.get<{ notifications: Note[] }>('/notifications?unread=1');
      const seen = shown.current;
      const fresh = notifications.filter((n) => !seen.has(n.id)).reverse();
      if (!fresh.length) return;
      fresh.forEach((n) => seen.add(n.id));
      save();
      if (readPerm() !== 'granted' || store(PREF_KEY) === 'off') return;
      // When the tab is open and focused the in-app badge and toast already show it.
      if (document.visibilityState === 'visible' && document.hasFocus()) return;
      for (const n of fresh.slice(-3)) await show({ id: n.id, title: n.title, body: n.body, url: notificationUrl(n, user.role) });
    } catch {
      /* offline — the next event or poll retries */
    }
  };

  useEffect(() => {
    if (enabled) registerWorker();
  }, [enabled]);
  useEffect(() => {
    if (!user) return;
    let saved: string[] | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(SEEN_KEY) || 'null');
    } catch {
      /* ignore */
    }
    if (saved) {
      shown.current = new Set(saved);
      announce();
      return;
    }
    api
      .get<{ notifications: Note[] }>('/notifications')
      .then((r) => (shown.current = new Set(r.notifications.map((n) => n.id))))
      .catch(() => (shown.current = new Set()))
      .finally(save);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clicking a notification focuses Hiremind and opens the related page.
  useEffect(() => {
    const go = (url: unknown) => typeof url === 'string' && nav(url.replace(location.origin, ''));
    const onWin = (e: Event) => go((e as CustomEvent).detail);
    const onSw = (e: MessageEvent) => e.data?.type === 'hiremind:navigate' && go(e.data.url);
    window.addEventListener('hiremind:navigate', onWin);
    navigator.serviceWorker?.addEventListener('message', onSw);
    return () => {
      window.removeEventListener('hiremind:navigate', onWin);
      navigator.serviceWorker?.removeEventListener('message', onSw);
    };
  }, [nav]);

  useLiveEvent(['notification'], () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(announce, 350);
  });
  return null;
}

/** One-time banner asking to turn on system notifications. */
export function DesktopNotifyPrompt() {
  const { user } = useAuth();
  const { permission, enabled, enable } = useDesktopNotify();
  const [hidden, setHidden] = useState(() => store(DISMISS_KEY) === '1');
  if (hidden || enabled || permission !== 'default' || !user) return null;
  const close = () => {
    store(DISMISS_KEY, '1');
    setHidden(true);
  };
  const what = user.role === 'candidate' ? 'interview invitations, shortlist updates and recruiter messages' : 'candidate replies and messages';
  return (
    <div className="tl-card-in flex flex-wrap items-center gap-3 border-b border-brand-100 bg-brand-50 px-4 py-2.5 text-[13.5px] text-brand-800 sm:px-8" role="region" aria-label="Notification permission">
      <BellRing className="size-4 shrink-0" />
      <span className="flex-1">Turn on browser notifications so you never miss {what}, even when this tab is in the background.</span>
      <button
        className="rounded-lg bg-brand-600 px-3 py-1 font-medium text-white hover:bg-brand-700"
        onClick={async () => {
          const p = await enable();
          if (p !== 'default') close();
        }}
      >
        Turn on
      </button>
      <button className="rounded-lg p-1 hover:bg-brand-100" aria-label="Not now" onClick={close}>
        <X className="size-4" />
      </button>
    </div>
  );
}
