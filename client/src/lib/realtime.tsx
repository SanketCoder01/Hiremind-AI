/**
 * Supabase Realtime.
 *  - postgres_changes on `notifications`, `messages` and `conversations`. Row-level security
 *    policies ensure each signed-in user only receives their own rows.
 *  - broadcast channels (names issued by the API) for "candidate data changed" signals, so
 *    recruiter dashboards and searches refresh the moment a candidate updates their profile.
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
const emit = (event: LiveEvent, payload: Record<string, unknown> = {}) => {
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
      // Make sure Realtime uses the signed-in user's JWT so RLS applies to postgres_changes.
      const token = await getAccessToken();
      if (token) supabase.realtime.setAuth(token);
      if (cancelled) return;
      const schema = realtime?.schema || 'public';
      const db = supabase
        .channel(`tl-db-${user.id}`)
        .on('postgres_changes', { event: 'INSERT', schema, table: 'notifications', filter: `user_id=eq.${user.id}` }, (p) => emit('notification', { id: (p.new as any)?.id }))
        .on('postgres_changes', { event: 'INSERT', schema, table: 'messages' }, (p) => emit('message', { conversationId: (p.new as any)?.conversation_id }))
        .on('postgres_changes', { event: 'UPDATE', schema, table: 'messages' }, (p) => emit('message_read', { conversationId: (p.new as any)?.conversation_id }))
        .on('postgres_changes', { event: '*', schema, table: 'conversations' }, (p) => emit('message', { conversationId: (p.new as any)?.id }))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') setConnected(true);
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') setConnected(false);
        });
      const bcast = (realtime?.channels || []).map((name) =>
        supabase
          .channel(name)
          .on('broadcast', { event: '*' }, (msg: { event: string; payload?: Record<string, unknown> }) => emit(msg.event as LiveEvent, msg.payload || {}))
          .subscribe()
      );
      channelsRef.current = [db, ...bcast];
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
