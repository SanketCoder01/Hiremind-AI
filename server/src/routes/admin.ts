/**
 * Admin panel API (platform-wide statistics).
 * - Not linked anywhere in the app. The page lives at a private URL and every request must
 *   carry the passcode from ADMIN_KEY in server/.env (header `x-admin-key`).
 * - Read-only: it only counts and lists; it never changes data.
 */
import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { getDb, fromJson } from '../db/index.js';
import { ah, HttpError } from '../lib/http.js';
import { regionOf } from '../ai/taxonomy.js';

const r = Router();

// Slow down passcode guessing.
r.use(rateLimit({ windowMs: 60 * 1000, limit: 40, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Wait a minute and try again.' } }));

function sameSecret(a: string, b: string) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!config.adminKey) return next(new HttpError(503, 'The admin panel is turned off. Set ADMIN_KEY in server/.env and restart the server.'));
  if (config.adminKey.length < 10) return next(new HttpError(503, 'ADMIN_KEY is too short. Use at least 10 characters in server/.env and restart the server.'));
  const given = String(req.header('x-admin-key') || '');
  if (!given || !sameSecret(given, config.adminKey)) return next(new HttpError(401, 'Wrong admin passcode'));
  next();
}
r.use(requireAdmin);

/** Last N days as YYYY-MM-DD (oldest first). */
function lastDays(n: number) {
  const out: string[] = [];
  const d = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`);
  }
  return out;
}

r.get('/check', (_req, res) => res.json({ ok: true }));

// Aggregate queries only (no full table loads), cached for a few seconds and shared between
// admins, so the 5-second refresh stays cheap even with a very large number of users.
let cache: { at: number; data: unknown } | null = null;
let loading: Promise<unknown> | null = null;

async function buildStats() {
  const db = await getDb();
  const days = lastDays(14);
  const since = new Date(days[0] + 'T00:00:00').toISOString();
  const placedSql = `EXISTS (SELECT 1 FROM match_results mr WHERE mr.candidate_id = u.id AND mr.status = 'selected')`;
  const companyExpr = `COALESCE(NULLIF(TRIM(rp.company), ''), ru.full_name, 'Unnamed company')`;

  // All totals in ONE query, then the lists a few at a time. Supabase's session pooler allows
  // only ~15 connections, so firing many queries at once can be refused.
  const t: any = await db.get(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE role = 'candidate') AS students,
      (SELECT COUNT(*) FROM users WHERE role = 'recruiter') AS recruiters,
      (SELECT COUNT(*) FROM (SELECT DISTINCT COALESCE(NULLIF(LOWER(TRIM(rp.company)), ''), u.id) AS k FROM users u LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id WHERE u.role = 'recruiter') x) AS companies,
      (SELECT COUNT(*) FROM users u WHERE u.role = 'candidate' AND ${placedSql}) AS placed,
      (SELECT COUNT(*) FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE u.role = 'candidate' AND COALESCE(p.open_to_offers, 1) = 1 AND ${placedSql}) AS placed_open,
      (SELECT COUNT(*) FROM candidate_profiles WHERE visibility = 'hidden') AS hidden_profiles,
      (SELECT COUNT(*) FROM users WHERE email_verified = 1) AS verified_emails,
      (SELECT COUNT(*) FROM jds) AS jds,
      (SELECT COUNT(*) FROM shortlists) AS shortlists,
      (SELECT COUNT(*) FROM interviews) AS interviews,
      (SELECT COUNT(*) FROM messages) AS messages`);
  const num = (k: string) => Number(t?.[k] || 0);
  const [users, students, recruiters, companies, placed, placedOpen, hiddenProfiles, verifiedEmails, jds, shortlists, interviews, messages] = [
    'users', 'students', 'recruiters', 'companies', 'placed', 'placed_open', 'hidden_profiles', 'verified_emails', 'jds', 'shortlists', 'interviews', 'messages',
  ].map(num);

  const [recentSignupRows, stateRows, pipelineRows] = await Promise.all([
    db.all(`SELECT role, created_at FROM users WHERE created_at >= $1`, [since]),
    db.all(`SELECT COALESCE(NULLIF(p.state, ''), 'Not set') AS k, COUNT(*) AS n FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE u.role = 'candidate' GROUP BY COALESCE(NULLIF(p.state, ''), 'Not set') ORDER BY n DESC`),
    db.all(`SELECT status AS k, COUNT(*) AS n FROM match_results WHERE eligible = 1 GROUP BY status`),
  ]);
  const [byCompanyRows, recentPlacementRows, latestUsers, companyRows] = await Promise.all([
    db.all(
      `SELECT ${companyExpr} AS k, COUNT(DISTINCT mr.candidate_id) AS n
         FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id
         LEFT JOIN recruiter_profiles rp ON rp.user_id = s.recruiter_id LEFT JOIN users ru ON ru.id = s.recruiter_id
        WHERE mr.status = 'selected' GROUP BY ${companyExpr} ORDER BY n DESC LIMIT 10`
    ),
    db.all(
      `SELECT c.full_name AS candidate, ${companyExpr} AS company, s.requirements_snapshot, COALESCE(mr.updated_at, mr.created_at) AS at
         FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id
         LEFT JOIN recruiter_profiles rp ON rp.user_id = s.recruiter_id LEFT JOIN users ru ON ru.id = s.recruiter_id
         LEFT JOIN users c ON c.id = mr.candidate_id
        WHERE mr.status = 'selected' ORDER BY COALESCE(mr.updated_at, mr.created_at) DESC LIMIT 10`
    ),
    db.all(
      `SELECT u.full_name, u.role, u.created_at, rp.company, CASE WHEN u.role = 'candidate' AND ${placedSql} THEN 1 ELSE 0 END AS placed
         FROM users u LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id ORDER BY u.created_at DESC LIMIT 12`
    ),
    db.all(
      `SELECT ${companyExpr.replace(/ru\./g, 'u.')} AS name, u.full_name AS recruiter, rp.industry, u.created_at AS joined,
              (SELECT COUNT(DISTINCT mr.candidate_id) FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id WHERE s.recruiter_id = u.id AND mr.status = 'selected') AS hires
         FROM users u LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id
        WHERE u.role = 'recruiter' ORDER BY hires DESC, u.created_at DESC LIMIT 15`
    ),
  ]);

  // Sign-ups per day, grouped by the server's local date (IST on an Indian machine).
  const dayOf = (iso: string) => {
    const x = new Date(iso);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  const signups = days.map((d) => ({
    date: d,
    label: new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    students: (recentSignupRows as any[]).filter((u) => u.role === 'candidate' && dayOf(u.created_at) === d).length,
    companies: (recentSignupRows as any[]).filter((u) => u.role === 'recruiter' && dayOf(u.created_at) === d).length,
  }));
  const byRegion = new Map<string, number>();
  for (const r of stateRows as any[]) {
    const k = r.k === 'Not set' ? 'Not set' : regionOf(r.k);
    byRegion.set(k, (byRegion.get(k) || 0) + Number(r.n));
  }
  const pairs = (rows: any[]) => rows.map((r) => ({ name: r.k, value: Number(r.n) }));

  return {
    generatedAt: new Date().toISOString(),
    totals: { users, students, recruiters, companies, placed, notPlaced: students - placed, placedOpenToOffers: placedOpen, hiddenProfiles, verifiedEmails, jds, shortlists, interviews, messages },
    placementRate: students ? Math.round((placed / students) * 100) : 0,
    signups,
    studentsByState: pairs(stateRows as any[]).slice(0, 12),
    studentsByRegion: [...byRegion.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    placementsByCompany: pairs(byCompanyRows as any[]),
    pipeline: pairs(pipelineRows as any[]),
    recentPlacements: (recentPlacementRows as any[]).map((s) => ({ candidate: s.candidate, company: s.company, jobTitle: fromJson<any>(s.requirements_snapshot, {}).jobTitle || null, at: s.at })),
    recentSignups: (latestUsers as any[]).map((u) => ({ name: u.full_name, role: u.role, company: u.company || null, at: u.created_at, placed: Number(u.placed) === 1 })),
    companies: (companyRows as any[]).map((c) => ({ name: c.name, recruiter: c.recruiter, industry: c.industry || null, joined: c.joined, hires: Number(c.hires) })),
  };
}

r.get(
  '/stats',
  ah(async (_req, res) => {
    if (cache && Date.now() - cache.at < 3000) return res.json(cache.data);
    if (!loading)
      loading = buildStats()
        .catch((e: any) => {
          console.error('[admin] stats failed:', e);
          throw new HttpError(500, `Could not load admin statistics: ${e?.message || e}`);
        })
        .then((data) => {
          cache = { at: Date.now(), data };
          return data;
        })
        .finally(() => {
          loading = null;
        });
    res.json(await loading);
  })
);

export default r;
