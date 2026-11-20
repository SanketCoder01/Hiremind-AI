/**
 * Browser Supabase client. URL + publishable key are fetched from the API (/api/auth/config),
 * so there is a single source of configuration (server/.env). The publishable key is safe in
 * the browser; data access is protected by the API and by row-level security.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;
let pending: Promise<SupabaseClient> | null = null;

export function initSupabase(): Promise<SupabaseClient> {
  if (client) return Promise.resolve(client);
  if (!pending) {
    pending = fetch('/api/auth/config')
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
      .then((cfg: { supabaseUrl: string; supabasePublishableKey: string }) => {
        if (!cfg.supabaseUrl || !cfg.supabasePublishableKey) throw new Error('Supabase is not configured on the server');
        client = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
          // Implicit flow so email links (confirm / reset) work even when opened on another device.
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'hiremind-auth' },
          realtime: { params: { eventsPerSecond: 10 } },
        });
        return client;
      })
      .catch((e) => {
        pending = null;
        throw e;
      });
  }
  return pending;
}

export const getSupabase = () => client;

/** Current access token (auto-refreshed by supabase-js), or null when signed out. */
export async function getAccessToken(): Promise<string | null> {
  if (!client) return null;
  const { data } = await client.auth.getSession();
  return data.session?.access_token ?? null;
}
