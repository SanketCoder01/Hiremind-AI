/**
 * Browser Supabase clients. URL + publishable key are fetched from the API (/api/auth/config),
 * so there is a single source of configuration (server/.env). The publishable key is safe in
 * the browser; data access is protected by the API and by row-level security.
 *
 * Separate sessions per role ("slots"):
 *   A candidate and a recruiter can be signed in at the same time in the same browser
 *   (for example one tab each) without logging each other out. Each role keeps its own
 *   saved session (`hiremind-auth-candidate` / `hiremind-auth-recruiter`).
 *   The active slot comes from the page: /candidate/* uses the candidate session and
 *   /recruiter/* uses the recruiter session. Public pages use the slot this tab used last.
 */
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { apiUrl } from './native';

export type Slot = 'candidate' | 'recruiter';
const SLOTS: Slot[] = ['candidate', 'recruiter'];
const storageKey = (s: Slot) => `hiremind-auth-${s}`;
const TAB_SLOT_KEY = 'hiremind-tab-slot';

interface Cfg {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

let cfg: Cfg | null = null;
let pendingCfg: Promise<Cfg> | null = null;
const clients: Partial<Record<Slot, SupabaseClient>> = {};
let urlDetectionUsed = false;

function hasStoredSession(s: Slot): boolean {
  try {
    return !!window.localStorage.getItem(storageKey(s));
  } catch {
    return false;
  }
}

/** Which role's session this page should use. */
export function currentSlot(): Slot {
  const p = window.location.pathname;
  if (p.startsWith('/recruiter')) return 'recruiter';
  if (p.startsWith('/candidate')) return 'candidate';
  try {
    const t = window.sessionStorage.getItem(TAB_SLOT_KEY);
    if (t === 'candidate' || t === 'recruiter') return t;
  } catch {
    /* ignore */
  }
  // New tab on a public page: use whichever role is signed in (candidate first).
  if (hasStoredSession('candidate')) return 'candidate';
  if (hasStoredSession('recruiter')) return 'recruiter';
  return 'candidate';
}

/** Remember the role this tab is using (for public pages such as Home or Login). */
export function setTabSlot(s: Slot) {
  try {
    window.sessionStorage.setItem(TAB_SLOT_KEY, s);
  } catch {
    /* ignore */
  }
}

function loadConfig(): Promise<Cfg> {
  if (cfg) return Promise.resolve(cfg);
  if (!pendingCfg) {
    pendingCfg = fetch(apiUrl('/api/auth/config'))
      .catch(() => {
        throw new Error('Cannot reach the Hiremind API. Make sure "npm run dev" is running and check its terminal for errors.');
      })
      .then(async (r) => {
        if (!r.ok) {
          let msg = '';
          try {
            msg = (await r.json()).error || '';
          } catch {
            /* not JSON: the dev proxy could not reach the API */
          }
          throw new Error(msg || 'The Hiremind API server (port 4000) is not running. Check the terminal where you ran "npm run dev" for the startup error.');
        }
        return r.json();
      })
      .then((c: Cfg) => {
        if (!c.supabaseUrl || !c.supabasePublishableKey) throw new Error('Supabase is not configured on the server');
        cfg = c;
        return c;
      })
      .catch((e) => {
        pendingCfg = null;
        throw e;
      });
  }
  return pendingCfg;
}

function makeClient(c: Cfg, s: Slot): SupabaseClient {
  // Only the first client created on a page reads tokens from an email link (confirm / reset),
  // so a link never creates a session in both slots. Wrong-slot sessions are moved afterwards.
  const detect = !urlDetectionUsed;
  urlDetectionUsed = true;
  return createClient(c.supabaseUrl, c.supabasePublishableKey, {
    // Implicit flow so email links (confirm / reset) work even when opened on another device.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: detect, flowType: 'implicit', storageKey: storageKey(s) },
    realtime: { params: { eventsPerSecond: 10 } },
  });
}

/** Supabase client for a role slot (default: the slot of the current page). */
export async function initSupabase(slot: Slot = currentSlot()): Promise<SupabaseClient> {
  const c = await loadConfig();
  if (!clients[slot]) clients[slot] = makeClient(c, slot);
  return clients[slot]!;
}

export const getSupabase = (slot: Slot = currentSlot()) => clients[slot] ?? null;

/** Current access token for the page's role (auto-refreshed by supabase-js), or null when signed out. */
export async function getAccessToken(slot: Slot = currentSlot()): Promise<string | null> {
  const client = clients[slot] ?? (cfg ? await initSupabase(slot) : null);
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}

const roleOf = (session: Session | null): Slot | null => {
  const r = session?.user?.user_metadata?.role;
  return r === 'recruiter' || r === 'candidate' ? r : null;
};

/**
 * Sign in without touching any saved session first, find out the account's role, then save
 * the session only in that role's slot. Signing in as a recruiter therefore never logs the
 * candidate out (and the other way round).
 */
export async function signInToOwnSlot(email: string, password: string): Promise<{ slot: Slot; error: any }> {
  const c = await loadConfig();
  const temp = createClient(c.supabaseUrl, c.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'hiremind-auth-temp' },
  });
  const { data, error } = await temp.auth.signInWithPassword({ email, password });
  if (error || !data.session) return { slot: currentSlot(), error: error || { message: 'Authentication failed' } };
  let slot = roleOf(data.session);
  if (!slot) {
    // Older accounts without role metadata: ask the API.
    try {
      const r = await fetch(apiUrl('/api/auth/me'), { headers: { authorization: `Bearer ${data.session.access_token}` } });
      const j = await r.json();
      slot = j?.user?.role === 'recruiter' ? 'recruiter' : 'candidate';
    } catch {
      slot = 'candidate';
    }
  }
  const target = await initSupabase(slot);
  const { error: e2 } = await target.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  if (e2) return { slot, error: e2 };
  setTabSlot(slot);
  return { slot, error: null };
}

/**
 * If a session landed in the wrong slot (e.g. a recruiter opened a confirmation link in a new
 * tab), move it to the right one. Returns the slot that now holds the session, or null.
 */
export async function placeSessionInOwnSlot(from: Slot): Promise<Slot | null> {
  const client = clients[from];
  if (!client) return null;
  const { data } = await client.auth.getSession();
  const s = data.session;
  if (!s) return null;
  const role = roleOf(s);
  if (!role || role === from) return from;
  const target = await initSupabase(role);
  const { error } = await target.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
  if (error) return from;
  // Forget the copy in the wrong slot without revoking the (shared) session.
  try {
    await client.auth.stopAutoRefresh();
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.removeItem(storageKey(from));
  } catch {
    /* ignore */
  }
  delete clients[from];
  setTabSlot(role);
  return role;
}

export const allSlots = () => SLOTS;
