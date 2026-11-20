/**
 * Authentication is handled by Supabase Auth.
 * The browser signs in with supabase-js and sends its Supabase access token as
 * `Authorization: Bearer <token>`. We verify it with Supabase (secret key, server-side),
 * then make sure a matching row exists in our `users` table (same id as auth.users.id).
 */
import type { NextFunction, Request, Response } from 'express';
import { getDb, now } from '../db/index.js';
import { supabase, pushToRecruiters } from '../lib/supabase.js';
import { logActivity } from '../services/notify.js';

export interface SessionUser {
  sub: string;
  role: 'candidate' | 'recruiter';
  email: string;
  name: string;
  emailVerified: boolean;
}
export interface AuthedRequest extends Request {
  user: SessionUser;
}

interface AuthUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, any>;
}

const cache = new Map<string, { user: AuthUser; exp: number }>();

/** Verify a Supabase access token. Results are cached for 30 s to avoid a network call per request. */
export async function verifySupabaseToken(token: string): Promise<AuthUser | null> {
  const hit = cache.get(token);
  if (hit && hit.exp > Date.now()) return hit.user;
  const sb = await supabase();
  if (!sb) throw new Error('Supabase is not configured on the server');
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return null;
  if (cache.size > 5000) cache.clear();
  cache.set(token, { user: data.user, exp: Date.now() + 30_000 });
  return data.user;
}

export const forgetToken = (token: string) => cache.delete(token);

/** Create our profile rows the first time a Supabase user calls the API. */
export async function ensureUserRow(au: AuthUser) {
  const db = await getDb();
  const existing = await db.get(`SELECT * FROM users WHERE id = $1`, [au.id]);
  const verified = au.email_confirmed_at ? 1 : 0;
  if (existing) {
    if (existing.email_verified !== verified || (au.email && existing.email !== au.email)) {
      await db.run(`UPDATE users SET email_verified = $1, email = $2 WHERE id = $3`, [verified, au.email || existing.email, au.id]);
      existing.email_verified = verified;
      existing.email = au.email || existing.email;
    }
    return existing;
  }
  const meta = au.user_metadata || {};
  // Role is chosen once at sign-up and is immutable afterwards (later metadata edits are ignored).
  const role: 'candidate' | 'recruiter' = meta.role === 'recruiter' ? 'recruiter' : 'candidate';
  const fullName = String(meta.full_name || meta.name || (au.email || 'User').split('@')[0]).slice(0, 100);
  const ts = now();
  await db.tx(async (t) => {
    await t.run(`INSERT INTO users (id, email, role, full_name, email_verified, created_at, last_login_at) VALUES ($1,$2,$3,$4,$5,$6,$6) ON CONFLICT (id) DO NOTHING`, [
      au.id, (au.email || `${au.id}@users.noreply`).toLowerCase(), role, fullName, verified, ts,
    ]);
    if (role === 'candidate') {
      await t.run(`INSERT INTO candidate_profiles (user_id, country, visibility, notify_on_discovery, other_links, updated_at) VALUES ($1,'India','visible',1,'[]',$2) ON CONFLICT (user_id) DO NOTHING`, [au.id, ts]);
      await t.run(`INSERT INTO candidate_preferences (user_id, preferred_states, preferred_cities, work_modes, job_types, open_to_relocate, updated_at) VALUES ($1,'[]','[]','[]','[]',0,$2) ON CONFLICT (user_id) DO NOTHING`, [au.id, ts]);
    } else {
      await t.run(`INSERT INTO recruiter_profiles (user_id, company, designation, updated_at) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id) DO NOTHING`, [
        au.id, meta.company ? String(meta.company).slice(0, 120) : null, meta.designation ? String(meta.designation).slice(0, 120) : null, ts,
      ]);
    }
  });
  await logActivity(au.id, 'account', role === 'candidate' ? 'Profile created' : 'Recruiter account created');
  if (role === 'candidate') await pushToRecruiters('candidates_changed', { reason: 'registered' });
  return db.get(`SELECT * FROM users WHERE id = $1`, [au.id]);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in to continue' });
  verifySupabaseToken(token)
    .then(async (au) => {
      if (!au) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      const row = await ensureUserRow(au);
      (req as AuthedRequest).user = { sub: row.id, role: row.role, email: row.email, name: row.full_name, emailVerified: !!row.email_verified };
      next();
    })
    .catch(next);
}

export const requireRole =
  (role: 'candidate' | 'recruiter') => (req: Request, res: Response, next: NextFunction) => {
    const u = (req as AuthedRequest).user;
    if (!u) return res.status(401).json({ error: 'Please sign in to continue' });
    if (u.role !== role) return res.status(403).json({ error: `This area is only available to ${role}s` });
    next();
  };

export const uid = (req: Request) => (req as AuthedRequest).user.sub;
