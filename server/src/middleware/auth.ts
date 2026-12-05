/**
 * Authentication is handled by Supabase Auth.
 * The browser signs in with supabase-js and sends its Supabase access token as
 * `Authorization: Bearer <token>`. We verify it with Supabase (secret key, server-side),
 * then make sure a matching row exists in our `users` table (same id as auth.users.id).
 */
import crypto from 'node:crypto';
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

// Verified tokens are cached briefly so a busy user does not cost a Supabase call per request.
// Keys are SHA-256 hashes (raw tokens are never kept in memory as map keys). The map is bounded:
// when full, the oldest entries are dropped first (Map keeps insertion order).
const TOKEN_TTL_MS = 60_000;
const MAX_CACHED = 50_000;
const cache = new Map<string, { user: AuthUser; row?: any; exp: number }>();
const keyOf = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function remember(key: string, entry: { user: AuthUser; row?: any; exp: number }) {
  cache.delete(key);
  cache.set(key, entry);
  if (cache.size > MAX_CACHED) {
    let drop = Math.ceil(MAX_CACHED * 0.1);
    for (const k of cache.keys()) {
      cache.delete(k);
      if (--drop <= 0) break;
    }
  }
}

/** Verify a Supabase access token (cached for 60 s). */
export async function verifySupabaseToken(token: string): Promise<AuthUser | null> {
  const key = keyOf(token);
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.user;
  const sb = await supabase();
  if (!sb) throw new Error('Supabase is not configured on the server');
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return null;
  remember(key, { user: data.user, exp: Date.now() + TOKEN_TTL_MS });
  return data.user;
}

export const forgetToken = (token: string) => cache.delete(keyOf(token));

/** Create our profile rows the first time a Supabase user calls the API. */
export async function ensureUserRow(au: AuthUser) {
  const db = await getDb();
  const existing = await db.get(`SELECT * FROM users WHERE id = $1`, [au.id]);
  const verified = au.email_confirmed_at ? 1 : 0;
  const email = (au.email || `${au.id}@users.noreply`).toLowerCase();
  // Supabase allows only one login per e-mail. Another row with this e-mail is left over from a login
  // that was deleted in the Supabase dashboard (then signed up again) — remove it so the new account works.
  const clearOrphans = async () => {
    const out = await db.run(`DELETE FROM users WHERE email = $1 AND id <> $2`, [email, au.id]);
    if (out.changes) console.warn(`[auth] removed ${out.changes} leftover account row(s) for ${email}`);
  };
  if (existing) {
    if (existing.email_verified !== verified || (au.email && existing.email !== email)) {
      if (au.email && existing.email !== email) await clearOrphans();
      await db.run(`UPDATE users SET email_verified = $1, email = $2 WHERE id = $3`, [verified, au.email ? email : existing.email, au.id]);
      existing.email_verified = verified;
      existing.email = au.email ? email : existing.email;
    }
    return existing;
  }
  const meta = au.user_metadata || {};
  // Role is chosen once at sign-up and is immutable afterwards (later metadata edits are ignored).
  const role: 'candidate' | 'recruiter' = meta.role === 'recruiter' ? 'recruiter' : 'candidate';
  const fullName = String(meta.full_name || meta.name || (au.email || 'User').split('@')[0]).slice(0, 100);
  const ts = now();
  await clearOrphans();
  await db.tx(async (t) => {
    await t.run(`INSERT INTO users (id, email, role, full_name, email_verified, created_at, last_login_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`, [
      au.id, email, role, fullName, verified, ts, ts,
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
      // Reuse the user row cached with the token; otherwise load (or create) it once.
      const key = keyOf(token);
      const hit = cache.get(key);
      let row = hit?.row;
      if (!row) {
        row = await ensureUserRow(au);
        if (hit) hit.row = row;
      }
      if (!row) return res.status(401).json({ error: 'Your account was not found. Please sign in again.' });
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
