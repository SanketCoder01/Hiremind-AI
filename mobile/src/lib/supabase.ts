/**
 * One Supabase Auth client for the app. The URL and publishable key come from the server
 * (/api/auth/config), exactly like the website, so there is a single place to configure.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { API_BASE, apiUrl } from './env';

interface Cfg {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

export const NOT_CONNECTED = API_BASE
  ? 'The server address in mobile/.env did not answer like the Hiremind server. Check VITE_API_URL (it must be the server that runs npm start).'
  : 'This app is not connected to a server yet. Create mobile/.env with VITE_API_URL=<your server address>, then build again.';

let client: SupabaseClient | null = null;
let pending: Promise<SupabaseClient> | null = null;
const CFG_KEY = 'hiremind-auth-config';

function makeClient(c: Cfg) {
  client = createClient(c.supabaseUrl, c.supabasePublishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'implicit', storageKey: 'hiremind-app-auth' },
    realtime: { params: { eventsPerSecond: 10 } },
  });
  return client;
}

/** Re-read the login settings in the background and keep them for the next launch. */
function refreshConfig() {
  fetch(apiUrl('/api/auth/config'))
    .then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null))
    .then((c: Cfg | null) => {
      if (c?.supabaseUrl && c.supabasePublishableKey) localStorage.setItem(CFG_KEY, JSON.stringify(c));
    })
    .catch(() => undefined);
}

export function getSupabase(): Promise<SupabaseClient> {
  if (client) return Promise.resolve(client);
  // Instant start: use the settings saved last time (no wait for a sleeping server).
  try {
    const cached = JSON.parse(localStorage.getItem(CFG_KEY) || 'null') as Cfg | null;
    if (cached?.supabaseUrl && cached.supabasePublishableKey) {
      refreshConfig();
      return Promise.resolve(makeClient(cached));
    }
  } catch {
    /* ignore */
  }
  if (!pending) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 75000);
    pending = fetch(apiUrl('/api/auth/config'), { signal: ctrl.signal })
      .catch(() => {
        throw new Error(`Cannot reach the Hiremind server${API_BASE ? ` at ${API_BASE}` : ''}. Check that the server is running and that this phone can reach it.`);
      })
      .finally(() => clearTimeout(timer))
      .then(async (r) => {
        const type = r.headers.get('content-type') || '';
        if (!type.includes('json')) throw new Error(NOT_CONNECTED);
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || 'The Hiremind server is not available right now.');
        return r.json() as Promise<Cfg>;
      })
      .then((c) => {
        if (!c.supabaseUrl || !c.supabasePublishableKey) throw new Error('Login is not configured on the server yet.');
        try {
          localStorage.setItem(CFG_KEY, JSON.stringify(c));
        } catch {
          /* ignore */
        }
        return makeClient(c);
      })
      .catch((e) => {
        pending = null;
        throw e;
      });
  }
  return pending;
}

export const supabaseNow = () => client;

export async function getAccessToken(): Promise<string | null> {
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}
