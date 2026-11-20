/**
 * Authentication via Supabase Auth (supabase-js). The Hiremind API receives the Supabase
 * access token and creates/loads the matching profile (users.id = auth.users.id).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { api, ApiError, setUnauthorizedHandler } from './api';
import { initSupabase } from './supabase';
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
  configError: string | null;
  /** True after the user arrived through a password-recovery email link. */
  recovery: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: RegisterInput) => Promise<{ user: User | null; needsConfirmation: boolean }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  verifyPassword: (password: string) => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);
const origin = () => window.location.origin;

/** Turn Supabase auth errors into friendly messages. */
function authError(e: { message?: string; code?: string; status?: number } | null): ApiError {
  const m = e?.message || 'Authentication failed';
  if (/email not confirmed/i.test(m) || e?.code === 'email_not_confirmed') return new ApiError(403, 'Please confirm your email address first. Check your inbox for the confirmation link.', { code: 'unconfirmed' });
  if (/invalid login credentials/i.test(m)) return new ApiError(401, 'Incorrect email or password');
  if (/already registered|already been registered|user_already_exists/i.test(m)) return new ApiError(409, 'An account with this email already exists. Log in instead.');
  if (/rate limit|too many/i.test(m) || e?.status === 429) return new ApiError(429, 'Too many attempts or emails sent. Please wait a few minutes and try again.');
  if (/password should be/i.test(m)) return new ApiError(400, m);
  return new ApiError(e?.status || 400, m);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [realtime, setRealtime] = useState<RealtimeConfig | null>(null);
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(false);
  const loadingMe = useRef<Promise<User | null> | null>(null);

  const loadMe = useCallback(async (): Promise<User | null> => {
    if (!loadingMe.current) {
      loadingMe.current = api
        .get<{ user: User; realtime: RealtimeConfig }>('/auth/me')
        .then((r) => {
          setUser(r.user);
          setRealtime(r.realtime);
          return r.user;
        })
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) {
            setUser(null);
            setRealtime(null);
            return null;
          }
          throw e;
        })
        .finally(() => {
          loadingMe.current = null;
        });
    }
    return loadingMe.current;
  }, []);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let attempt = 0;
    const start = () =>
      initSupabase()
        .then(async (client) => {
          if (cancelled) return;
          setConfigError(null);
          setSb(client);
          const { data } = client.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') setRecovery(true);
            if (event === 'SIGNED_OUT' || !session) {
              setUser(null);
              setRealtime(null);
            } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
              // Defer: never await other Supabase calls inside this callback.
              setTimeout(() => loadMe().catch(() => undefined), 0);
            }
          });
          unsub = () => data.subscription.unsubscribe();
          const { data: s } = await client.auth.getSession();
          if (s.session) await loadMe().catch(() => undefined);
          setLoading(false);
        })
        .catch((e) => {
          if (cancelled) return;
          // Show the server's exact reason, and keep retrying until the API is ready.
          setConfigError(e?.message || 'Cannot connect to the server');
          setLoading(false);
          // Back off gently: 3 s, 5 s, 8 s … up to 20 s between attempts.
          attempt++;
          retry = setTimeout(start, Math.min(20000, 2000 + attempt * 3000));
        });
    start();
    setUnauthorizedHandler(() => {
      initSupabase().then((c) => c.auth.signOut()).catch(() => undefined);
      setUser(null);
    });
    return () => {
      cancelled = true;
      unsub?.();
      if (retry) clearTimeout(retry);
    };
  }, [loadMe]);

  const value = useMemo<AuthCtx>(
    () => ({
      user,
      realtime,
      supabase: sb,
      loading,
      configError,
      recovery,
      async login(email, password) {
        const client = await initSupabase();
        const { error } = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw authError(error);
        const u = await loadMe();
        if (!u) throw new ApiError(401, 'Could not load your profile. Please try again.');
        return u;
      },
      async register(d) {
        const client = await initSupabase();
        const { data, error } = await client.auth.signUp({
          email: d.email.trim().toLowerCase(),
          password: d.password,
          options: {
            emailRedirectTo: `${origin()}/verify-email`,
            data: { full_name: d.fullName.trim(), role: d.role, company: d.company?.trim() || null, designation: d.designation?.trim() || null },
          },
        });
        if (error) throw authError(error);
        // With email confirmation on, Supabase returns a user with no identities for an existing email.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw authError({ message: 'already registered' });
        if (data.session) {
          const u = await loadMe();
          return { user: u, needsConfirmation: false };
        }
        return { user: null, needsConfirmation: true };
      },
      async logout() {
        const client = await initSupabase();
        await client.auth.signOut();
        setUser(null);
        setRealtime(null);
      },
      async refresh() {
        await loadMe().catch(() => undefined);
      },
      async resendConfirmation(email) {
        const client = await initSupabase();
        const { error } = await client.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: `${origin()}/verify-email` } });
        if (error) throw authError(error);
      },
      async requestPasswordReset(email) {
        const client = await initSupabase();
        const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${origin()}/reset-password` });
        if (error) throw authError(error);
      },
      async updatePassword(password) {
        const client = await initSupabase();
        const { error } = await client.auth.updateUser({ password });
        if (error) throw authError(error);
        setRecovery(false);
      },
      async verifyPassword(password) {
        const client = await initSupabase();
        if (!user) throw new ApiError(401, 'Not signed in');
        const { error } = await client.auth.signInWithPassword({ email: user.email, password });
        if (error) throw /invalid login/i.test(error.message) ? new ApiError(400, 'Password is incorrect') : authError(error);
      },
    }),
    [user, realtime, sb, loading, configError, recovery, loadMe]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

export const homeFor = (role: Role) => (role === 'recruiter' ? '/recruiter' : '/candidate');
