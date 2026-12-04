/**
 * Live updates (Supabase Realtime broadcast), same channels as the website. The server sends a
 * small "something changed" signal; screens refetch through the API, so no private data travels
 * over Realtime. When the connection drops, screens fall back to refreshing every 20 s.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useAuth } from './auth';
import { getAccessToken } from './supabase';

export type LiveEvent = 'notification' | 'message' | 'message_read' | 'candidates_changed';

let connected = false;
const listeners = new Set<(c: boolean) => void>();
const setConnected = (c: boolean) => {
  connected = c;
  listeners.forEach((l) => l(c));
};
let pendingCandidates: ReturnType<typeof setTimeout> | null = null;

const emit = (event: LiveEvent, payload: Record<string, unknown> = {}) => {
  if (event === 'candidates_changed') {
    if (pendingCandidates) return;
    pendingCandidates = setTimeout(() => {
      pendingCandidates = null;
      window.dispatchEvent(new CustomEvent('hm:live', { detail: { event, payload } }));
    }, Math.random() * 4000);
    return;
  }
  window.dispatchEvent(new CustomEvent('hm:live', { detail: { event, payload } }));
  window.dispatchEvent(new Event('hm:badges'));
};

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, realtime, supabase } = useAuth();
  const chans = useRef<RealtimeChannel[]>([]);

  useEffect(() => {
    if (!user || !supabase) return;
    let cancelled = false;
    (async () => {
      const token = await getAccessToken();
      if (token) supabase.realtime.setAuth(token);
      if (cancelled) return;
      chans.current = (realtime?.channels || []).map((name, i) =>
        supabase
          .channel(name)
          .on('broadcast', { event: '*' }, (m: { event: string; payload?: Record<string, unknown> }) => emit(m.event as LiveEvent, m.payload || {}))
          .subscribe((status) => {
            if (i !== 0) return;
            if (status === 'SUBSCRIBED') setConnected(true);
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setConnected(false);
          })
      );
    })();
    return () => {
      cancelled = true;
      chans.current.forEach((c) => supabase.removeChannel(c));
      chans.current = [];
      setConnected(false);
    };
  }, [user?.id, realtime, supabase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session) supabase.realtime.setAuth(session.access_token);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  return <>{children}</>;
}

export function useLiveStatus() {
  const [c, setC] = useState(connected);
  useEffect(() => {
    listeners.add(setC);
    return () => void listeners.delete(setC);
  }, []);
  return c;
}

/** Run `cb` when one of `events` arrives (or every `pollMs` while offline). */
export function useLive(events: LiveEvent[], cb: (p: Record<string, unknown>) => void, pollMs = 20000) {
  const ref = useRef(cb);
  ref.current = cb;
  const live = useLiveStatus();
  const key = events.join(',');
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail as { event: LiveEvent; payload: Record<string, unknown> };
      if (key.split(',').includes(d.event)) ref.current(d.payload);
    };
    window.addEventListener('hm:live', h);
    const t = live ? null : setInterval(() => document.visibilityState === 'visible' && ref.current({ polled: true }), pollMs);
    return () => {
      window.removeEventListener('hm:live', h);
      if (t) clearInterval(t);
    };
  }, [key, live, pollMs]);
}
