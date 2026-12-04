/**
 * Supabase Realtime (broadcast only, built to scale to thousands of users online).
 *  - Each user listens on a private, unguessable channel (name issued by the API). The server
 *    sends small "something changed" signals there for notifications and messages; the page
 *    then refetches through the authenticated API, so no private data travels over Realtime.
 *  - Recruiters also listen on a shared channel for "candidate data changed" signals.
 *  - Broadcast instead of postgres_changes: Supabase does not have to check every database
 *    change against every connected user.
 * Events are re-dispatched as window events; pages use `useLiveEvent` to refetch. If the
 * Realtime connection drops, `useLiveEvent` falls back to periodic refresh.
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
// Shared "candidates changed" signals reach every recruiter at once. Each browser waits a random
// 0–4 s before refetching (and folds repeats together), so the server is not hit by thousands
// of identical requests in the same instant.
let pendingCandidates: ReturnType<typeof setTimeout> | null = null;
const emit = (event: LiveEvent, payload: Record<string, unknown> = {}) => {
  if (event === 'candidates_changed') {
    if (pendingCandidates) return;
    pendingCandidates = setTimeout(() => {
      pendingCandidates = null;
      window.dispatchEvent(new CustomEvent('tl:live', { detail: { event, payload } }));
    }, Math.random() * 4000);
    return;
  }
  window.dispatchEvent(new CustomEvent('tl:live', { detail: { event, payload } }));
  if (event === 'notification' || event === 'message' || event === 'message_read') window.dispatchEvent(new Event('tl:notifications'));
};

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, realtime, supabase } = useAuth();
  const channelsRef = useRef<RealtimeChannel[]>([]);

  useEffect(() => {
    if (!user || !supabase) return;
    let cancelled = false;
    (async () => {
      const token = await getAccessToken();
      if (token) supabase.realtime.setAuth(token);
      if (cancelled) return;
      const names = realtime?.channels || [];
      const bcast = names.map((name, i) =>
        supabase
          .channel(name)
          .on('broadcast', { event: '*' }, (msg: { event: string; payload?: Record<string, unknown> }) => emit(msg.event as LiveEvent, msg.payload || {}))
          .subscribe((status) => {
            // The first channel is the user's own; its state is the "live" indicator.
            if (i !== 0) return;
            if (status === 'SUBSCRIBED') setConnected(true);
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setConnected(false);
          })
      );
      channelsRef.current = bcast;
    })();
    return () => {
      cancelled = true;
      for (const ch of channelsRef.current) supabase.removeChannel(ch);
      channelsRef.current = [];
      setConnected(false);
    };
  }, [user?.id, realtime, supabase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the Realtime JWT fresh when supabase-js refreshes the session.
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session) supabase.realtime.setAuth(session.access_token);
    });
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  return <>{children}</>;
}

export function useRealtimeStatus() {
  const [c, setC] = useState(connected);
  useEffect(() => {
    listeners.add(setC);
    return () => {
      listeners.delete(setC);
    };
  }, []);
  return c;
}

/** Run `cb` whenever one of `events` arrives (or every `pollMs` while Realtime is disconnected). */
export function useLiveEvent(events: LiveEvent[], cb: (payload: Record<string, unknown>) => void, pollMs = 20000) {
  const ref = useRef(cb);
  ref.current = cb;
  const live = useRealtimeStatus();
  const key = events.join(',');
  useEffect(() => {
    const handler = (e: Event) => {
      const d = (e as CustomEvent).detail as { event: LiveEvent; payload: Record<string, unknown> };
      if (key.split(',').includes(d.event)) ref.current(d.payload);
    };
    window.addEventListener('tl:live', handler);
    const t = live ? null : setInterval(() => document.visibilityState === 'visible' && ref.current({ polled: true }), pollMs);
    return () => {
      window.removeEventListener('tl:live', handler);
      if (t) clearInterval(t);
    };
  }, [key, live, pollMs]);
}
