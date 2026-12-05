/** Sign-in state for the app (Supabase Auth + the Hiremind profile from /api/auth/me). */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { api, ApiError, setUnauthorizedHandler } from './api';
import { getSupabase } from './supabase';
import { siteUrl } from './env';
import { unregisterPush } from './notify';
import type { Role, User } from './types';

export interface RealtimeConfig {
  schema?: string;
  channels: string[];
}

interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  company?: string;
  designation?: string;
}

interface AuthCtx {
  user: User | null;
  realtime: RealtimeConfig | null;
  supabase: SupabaseClient | null;
  loading: boolean;
  offline: string | null;
  login: (email: string, password: string) => Promise<User>;
  register: (d: RegisterInput) => Promise<{ user: User | null; needsConfirmation: boolean }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  retry: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

// Last signed-in profile, so the app opens straight to Home while the server wakes up.
const ME_KEY = 'hiremind-me';
const readMe = (): { user: User; realtime: RealtimeConfig } | null => {
  try {
    return JSON.parse(localStorage.getItem(ME_KEY) || 'null');
  } catch {
    return null;
  }
};
const writeMe = (v: { user: User; realtime: RealtimeConfig } | null) => {
  try {
    if (v) localStorage.setItem(ME_KEY, JSON.stringify(v));
    else localStorage.removeItem(ME_KEY);
  } catch {
    /* ignore */
  }
};

function authError(e: { message?: string; code?: string; status?: number } | null): ApiError {
  const m = e?.message || 'Authentication failed';
  if (/email not confirmed/i.test(m) || e?.code === 'email_not_confirmed') return new ApiError(403, 'Please confirm your email first — open the link we sent to your inbox.', { code: 'unconfirmed' });
  if (/invalid login credentials/i.test(m)) return new ApiError(401, 'Incorrect email or password');
  if (/already registered|already been registered|user_already_exists/i.test(m)) return new ApiError(409, 'An account with this email already exists. Log in instead.');
  if (/rate limit|too many/i.test(m) || e?.status === 429) return new ApiError(429, 'Too many attempts. Please wait a few minutes and try again.');
  return new ApiError(e?.status || 400, m);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [realtime, setRealtime] = useState<RealtimeConfig | null>(null);
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const meReq = useRef<Promise<User | null> | null>(null);

  const loadMe = useCallback(async () => {
    if (!meReq.current) {
      meReq.current = api
        .get<{ user: User; realtime: RealtimeConfig }>('/auth/me')
        .then((r) => {
          setUser(r.user);
          setRealtime(r.realtime);
          writeMe(r);
          return r.user;
        })
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) {
            setUser(null);
            writeMe(null);
            return null;
          }
          throw e;
        })
        .finally(() => (meReq.current = null));
    }
    return meReq.current;
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    getSupabase()
      .then(async (client) => {
        if (cancelled) return;
        setOffline(null);
        setSb(client);
        const { data } = client.auth.onAuthStateChange((event, session) => {
          if (event === 'SIGNED_OUT' || !session) {
            setUser(null);
            setRealtime(null);
            writeMe(null);
          } else if (event === 'USER_UPDATED') setTimeout(() => loadMe().catch(() => undefined), 0);
        });
        unsub = () => data.subscription.unsubscribe();
        const { data: s } = await client.auth.getSession();
        const cached = readMe();
        if (s.session && cached?.user?.id === s.session.user.id) {
          // Open instantly with the saved profile; refresh it (and check the session) in the background.
          setUser(cached.user);
          setRealtime(cached.realtime);
          setLoading(false);
          loadMe().catch(() => undefined);
          return;
        }
        if (s.session) await loadMe().catch((e) => setOffline(e instanceof ApiError && e.status === 0 ? e.message : null));
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setOffline(e?.message || 'Cannot reach the server');
        setLoading(false);
      });
    setUnauthorizedHandler(() => {
      getSupabase()
        .then((c) => c.auth.signOut({ scope: 'local' }))
        .catch(() => undefined);
      writeMe(null);
      setUser(null);
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [loadMe, attempt]);

  const value = useMemo<AuthCtx>(
    () => ({
      user,
      realtime,
      supabase: sb,
      loading,
      offline,
      retry: () => {
        setLoading(true);
        setAttempt((a) => a + 1);
      },
      async login(email, password) {
        const client = await getSupabase();
        const { error } = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw authError(error);
        setSb(client);
        const u = await loadMe();
        if (!u) throw new ApiError(401, 'Could not load your profile. Please try again.');
        return u;
      },
      async register(d) {
        const client = await getSupabase();
        const { data, error } = await client.auth.signUp({
          email: d.email.trim().toLowerCase(),
          password: d.password,
          options: {
            emailRedirectTo: `${siteUrl()}/verify-email?app=1`,
            data: { full_name: d.fullName.trim(), role: d.role, company: d.company?.trim() || null, designation: d.designation?.trim() || null },
          },
        });
        if (error) throw authError(error);
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw authError({ message: 'already registered' });
        if (data.session) {
          const u = await loadMe().catch(() => null);
          return { user: u, needsConfirmation: false };
        }
        return { user: null, needsConfirmation: true };
      },
      async logout() {
        await unregisterPush().catch(() => undefined);
        const client = await getSupabase();
        await client.auth.signOut({ scope: 'local' });
        writeMe(null);
        setUser(null);
        setRealtime(null);
      },
      async refresh() {
        await loadMe().catch(() => undefined);
      },
      async resendConfirmation(email) {
        const client = await getSupabase();
        const { error } = await client.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: `${siteUrl()}/verify-email?app=1` } });
        if (error) throw authError(error);
      },
      async requestPasswordReset(email) {
        const client = await getSupabase();
        const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${siteUrl()}/reset-password?app=1` });
        if (error) throw authError(error);
      },
      async updatePassword(password) {
        const client = await getSupabase();
        const { error } = await client.auth.updateUser({ password });
        if (error) throw authError(error);
      },
    }),
    [user, realtime, sb, loading, offline, loadMe]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
