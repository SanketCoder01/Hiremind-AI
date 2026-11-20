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

export async function broadcast(topic: string, event: string, payload: Record<string, unknown> = {}) {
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

export const pushToUser = (userId: string, event: string, payload?: Record<string, unknown>) => broadcast(userChannel(userId), event, payload);
export const pushToRecruiters = (event: string, payload?: Record<string, unknown>) => broadcast(recruitersChannel(), event, payload);
