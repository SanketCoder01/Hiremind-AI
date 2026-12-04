import { Router } from 'express';
import { z } from 'zod';
import { getDb, id, now } from '../db/index.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, uid } from '../middleware/auth.js';
import { mapNotification } from './candidate.js';
import { llmInfo } from '../ai/llm.js';
import { INDIAN_STATES, SKILLS, SKILL_CATEGORIES, CITY_STATE, STATE_REGION } from '../ai/taxonomy.js';
import { sendStoredFile } from '../lib/files.js';
import { config } from '../config.js';
import { status } from '../status.js';
import { pushConfigured, removeDeviceToken, saveDeviceToken } from '../lib/push.js';

// ---------- Public ----------
export const publicRouter = Router();

publicRouter.get(
  '/health',
  ah(async (_req, res) => {
    res.json({ ok: status.ready, ready: status.ready, error: status.error, storageError: status.storageError, db: config.db.client, storage: config.supabase.url && config.supabase.secretKey ? 'supabase' : 'local', realtime: !!(config.supabase.url && config.supabase.publishableKey), push: pushConfigured(), llm: llmInfo(), email: config.smtp.host ? 'smtp' : 'outbox' });
  })
);

publicRouter.get('/meta', (_req, res) => {
  res.json({
    states: INDIAN_STATES,
    stateRegions: STATE_REGION,
    cities: Object.keys(CITY_STATE).sort(),
    skillCategories: SKILL_CATEGORIES,
    skills: SKILLS.map((s) => ({ name: s.name, category: s.category })),
    llm: llmInfo(),
  });
});

/** Platform statistics from the live database. Live values. */
publicRouter.get(
  '/stats',
  ah(async (_req, res) => {
    const db = await getDb();
    const n = async (sql: string) => Number((await db.get<{ n: number }>(sql))?.n || 0);
    res.json({
      live: true,
      candidates: await n(`SELECT COUNT(*) AS n FROM users WHERE role = 'candidate'`),
      skills: await n(`SELECT COUNT(*) AS n FROM skills`),
      evidence: await n(`SELECT COUNT(*) AS n FROM evidence_records`),
      matches: await n(`SELECT COUNT(*) AS n FROM match_results WHERE eligible = 1`),
      regions: await n(`SELECT COUNT(DISTINCT state) AS n FROM candidate_profiles WHERE state IS NOT NULL`),
    });
  })
);

publicRouter.post(
  '/contact',
  ah(async (req, res) => {
    const b = z
      .object({
        name: z.string().trim().min(2, 'Please enter your name').max(100),
        email: z.string().trim().max(200).email('Enter a valid email'),
        subject: z.string().trim().max(150).optional(),
        message: z.string().trim().min(10, 'Message should be at least 10 characters').max(3000),
      })
      .parse(req.body);
    const db = await getDb();
    await db.run(`INSERT INTO contact_messages (id, name, email, subject, message, created_at) VALUES ($1,$2,$3,$4,$5,$6)`, [id(), b.name, b.email, b.subject || null, b.message, now()]);
    res.status(201).json({ ok: true });
  })
);

/** Avatars use random 128-bit file names and are served without auth so <img> tags work. */
publicRouter.get(
  '/files/avatars/:name',
  ah(async (req, res) => {
    res.setHeader('Cache-Control', 'private, max-age=86400');
    await sendStoredFile(res, 'avatars', req.params.name, undefined, true);
  })
);

// ---------- Notifications (both roles) ----------
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  '/',
  ah(async (req, res) => {
    const db = await getDb();
    const unreadOnly = req.query.unread === '1';
    const rows = await db.all(
      `SELECT * FROM notifications WHERE user_id = $1 ${unreadOnly ? 'AND is_read = 0' : ''} ORDER BY created_at DESC LIMIT 200`,
      [uid(req)]
    );
    const unread = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND is_read = 0`, [uid(req)]);
    res.json({ notifications: rows.map(mapNotification), unread: Number(unread?.n || 0) });
  })
);

notificationsRouter.get(
  '/unread-count',
  ah(async (req, res) => {
    const db = await getDb();
    const unread = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND is_read = 0`, [uid(req)]);
    res.json({ unread: Number(unread?.n || 0) });
  })
);

notificationsRouter.patch(
  '/:id',
  ah(async (req, res) => {
    const { read } = z.object({ read: z.boolean() }).parse(req.body);
    const db = await getDb();
    const out = await db.run(`UPDATE notifications SET is_read = $1 WHERE id = $2 AND user_id = $3`, [read ? 1 : 0, req.params.id, uid(req)]);
    if (!out.changes) throw new HttpError(404, 'Notification not found');
    res.json({ ok: true });
  })
);

notificationsRouter.post(
  '/read-all',
  ah(async (req, res) => {
    const db = await getDb();
    await db.run(`UPDATE notifications SET is_read = 1 WHERE user_id = $1`, [uid(req)]);
    res.json({ ok: true });
  })
);

notificationsRouter.delete(
  '/:id',
  ah(async (req, res) => {
    const db = await getDb();
    const out = await db.run(`DELETE FROM notifications WHERE id = $1 AND user_id = $2`, [req.params.id, uid(req)]);
    if (!out.changes) throw new HttpError(404, 'Notification not found');
    res.json({ ok: true });
  })
);

// ---------- Phones registered for push notifications (mobile app) ----------
export const devicesRouter = Router();
devicesRouter.use(requireAuth);
const deviceBody = z.object({ token: z.string().trim().min(20).max(4096), platform: z.enum(['android', 'ios', 'web']).default('android') });

devicesRouter.post(
  '/',
  ah(async (req, res) => {
    const b = deviceBody.parse(req.body);
    await saveDeviceToken(uid(req), b.token, b.platform);
    res.json({ ok: true, push: pushConfigured() });
  })
);

devicesRouter.delete(
  '/',
  ah(async (req, res) => {
    const b = deviceBody.pick({ token: true }).parse(req.body);
    await removeDeviceToken(uid(req), b.token);
    res.json({ ok: true });
  })
);
