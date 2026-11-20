/**
 * Account endpoints. Sign-up, sign-in, email verification and password reset are performed
 * by Supabase Auth directly from the browser (supabase-js). This router exposes the
 * Hiremind profile for the signed-in Supabase user and handles account deletion.
 */
import { Router } from 'express';
import { z } from 'zod';
import { getDb, now } from '../db/index.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, uid, forgetToken, type AuthedRequest } from '../middleware/auth.js';
import { deleteStoredFile } from '../lib/files.js';
import { pushToRecruiters, recruitersChannel, supabase, userChannel } from '../lib/supabase.js';
import { config } from '../config.js';
import { PG_SCHEMA } from '../db/index.js';

const r = Router();

r.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const db = await getDb();
    const u = await db.get(`SELECT * FROM users WHERE id = $1`, [uid(req)]);
    if (!u) throw new HttpError(401, 'Account no longer exists');
    await db.run(`UPDATE users SET last_login_at = $1 WHERE id = $2`, [now(), u.id]);
    const extra: any =
      u.role === 'candidate'
        ? (await db.get(`SELECT avatar_path, headline FROM candidate_profiles WHERE user_id = $1`, [u.id])) || {}
        : (await db.get(`SELECT company, designation FROM recruiter_profiles WHERE user_id = $1`, [u.id])) || {};
    res.json({
      user: {
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        role: u.role,
        emailVerified: !!u.email_verified,
        createdAt: u.created_at,
        avatarPath: extra.avatar_path || null,
        headline: extra.headline || null,
        company: extra.company || null,
        designation: extra.designation || null,
      },
      // Broadcast channels for "candidate data changed" signals. Messages and notifications use
      // Supabase postgres_changes protected by row-level security.
      realtime: { schema: config.db.client === 'postgres' ? PG_SCHEMA : 'public', channels: [userChannel(u.id), ...(u.role === 'recruiter' ? [recruitersChannel()] : [])] },
    });
  })
);

r.put(
  '/name',
  requireAuth,
  ah(async (req, res) => {
    const { fullName } = z.object({ fullName: z.string().trim().min(2).max(100) }).parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE users SET full_name = $1 WHERE id = $2`, [fullName, uid(req)]);
    res.json({ ok: true });
  })
);

/** Permanently delete the account: Hiremind data, stored files and the Supabase Auth user. */
r.delete(
  '/account',
  requireAuth,
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    const u = await db.get(`SELECT role FROM users WHERE id = $1`, [me]);
    const files = await db.get(`SELECT avatar_path, resume_path FROM candidate_profiles WHERE user_id = $1`, [me]);
    const jdFiles = await db.all(`SELECT file_path FROM jds WHERE recruiter_id = $1 AND file_path IS NOT NULL`, [me]);
    const sb = await supabase();
    if (sb) {
      const { error } = await sb.auth.admin.deleteUser(me);
      if (error && !/not found/i.test(error.message)) throw new HttpError(502, `Could not delete the login: ${error.message}`);
    }
    await db.run(`DELETE FROM users WHERE id = $1`, [me]);
    await deleteStoredFile('avatars', files?.avatar_path);
    await deleteStoredFile('resumes', files?.resume_path);
    for (const j of jdFiles) await deleteStoredFile('jds', j.file_path);
    const h = req.headers.authorization || '';
    forgetToken(h.slice(7));
    if (u?.role === 'candidate') await pushToRecruiters('candidates_changed', { reason: 'deleted' });
    res.json({ ok: true });
  })
);

/** Public: values the browser needs to initialise supabase-js (publishable key is safe to expose). */
r.get('/config', (_req, res) => {
  res.json({ supabaseUrl: config.supabase.url, supabasePublishableKey: config.supabase.publishableKey });
});

export default r;
export type { AuthedRequest };
