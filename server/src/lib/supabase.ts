/**
 * Server-side Supabase client (secret key — NEVER exposed to the browser).
 * Used for Storage (resumes, JD files, avatars) and Realtime broadcasts.
 */
import crypto from 'node:crypto';
import { config, supabaseEnabled } from '../config.js';

let client: any = null;

export async function supabase() {
  if (!supabaseEnabled()) return null;
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(config.supabase.url, config.supabase.secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

// ---------- Realtime ----------
/**
 * Realtime design: the server broadcasts small "something changed" signals on unguessable,
 * per-user channel names (HMAC of the user id). Broadcast payloads never contain private data —
 * clients refetch through the authenticated API, so access control stays on the server.
 */
const sig = (s: string) => crypto.createHmac('sha256', config.jwtSecret).update(s).digest('hex').slice(0, 24);
export const userChannel = (userId: string) => `tl-user-${sig('user:' + userId)}`;
export const recruitersChannel = () => `tl-recruiters-${sig('recruiters')}`;

async function send(topic: string, event: string, payload: Record<string, unknown>) {
  const sb = await supabase();
  if (!sb) return;
  try {
    const ch = sb.channel(topic, { config: { broadcast: { ack: false } } });
    const msg = { type: 'broadcast', event, payload: { ...payload, at: Date.now() } };
    if (typeof ch.httpSend === 'function') await ch.httpSend(event, msg.payload);
    else await ch.send(msg);
    await sb.removeChannel(ch);
  } catch (e: any) {
    if (process.env.NODE_ENV !== 'test') console.warn('[realtime] broadcast failed:', e?.message || e);
  }
}

/**
 * Fire-and-forget: API responses never wait for Realtime. Errors are logged, not thrown.
 * Returns a resolved promise so existing `await pushTo...()` calls stay instant.
 */
export function broadcast(topic: string, event: string, payload: Record<string, unknown> = {}): Promise<void> {
  void send(topic, event, payload);
  return Promise.resolve();
}

export const pushToUser = (userId: string, event: string, payload?: Record<string, unknown>) => broadcast(userChannel(userId), event, payload);

// ---------- "Candidate data changed" ----------
// Hooks run on every change (used to refresh the shared candidate cache).
const changeHooks = new Set<() => void>();
export const onCandidatesChanged = (fn: () => void) => changeHooks.add(fn);

// Throttle: with thousands of recruiters online, one signal per candidate edit would make
// every dashboard refetch at once. Send at most one signal per window; edits made during the
// window are folded into a single trailing signal.
const THROTTLE_MS = Number(process.env.REALTIME_THROTTLE_SECONDS || 10) * 1000;
let lastSent = 0;
let trailing: ReturnType<typeof setTimeout> | null = null;

export function pushToRecruiters(event: string, payload: Record<string, unknown> = {}): Promise<void> {
  if (event !== 'candidates_changed') return broadcast(recruitersChannel(), event, payload);
  changeHooks.forEach((fn) => fn());
  const wait = lastSent + THROTTLE_MS - Date.now();
  if (wait <= 0) {
    lastSent = Date.now();
    return broadcast(recruitersChannel(), event, payload);
  }
  if (!trailing)
    trailing = setTimeout(() => {
      trailing = null;
      lastSent = Date.now();
      void send(recruitersChannel(), event, { reason: 'batch' });
    }, wait);
  trailing.unref?.();
  return Promise.resolve();
}
