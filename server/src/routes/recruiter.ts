import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { getDb, id, now, toJson, fromJson } from '../db/index.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole, uid } from '../middleware/auth.js';
import { candidateCard, loadBundles, getCandidatePool, candidatePoolVersion } from '../services/candidates.js';
import { logActivity, notify, STATUS_FLOW, STATUS_LABEL, type PipelineStatus } from '../services/notify.js';
import { getAnalysis, parseMatchRow, runMatching } from '../services/matching.js';
import { changeStatus, getOwnedMatch } from '../services/pipeline.js';
import { getPlacement, getPlacements, placementCounts } from '../services/placement.js';
import type { CandidateBundle } from '../ai/types.js';
import { verifyCandidateLinks } from '../services/linkcheck.js';
import { analyzeJD, sanitizeAnalysis } from '../ai/jdAnalyzer.js';
import { detectHiddenSkills, collectSkillEvidence, experienceSummary, isDemonstrated } from '../ai/evidence.js';
import { applyFilters, describeFilters, interpretQuery } from '../ai/assistant.js';
import { buildComparison, comparisonNarrative } from '../ai/comparison.js';
import { canonicalSkill, degreeLevel, EDU_LEVELS, regionOf, type EduLevel } from '../ai/taxonomy.js';
import { llmInfo } from '../ai/llm.js';
import { ensureConversation, sendMessage } from './messages.js';
import { assertFileContent, deleteStoredFile, extractText, sendStoredFile, storeFile, uploadJd } from '../lib/files.js';
import { mapActivity, mapInterview } from './candidate.js';
import type { MatchResult } from '../ai/types.js';

const r = Router();
r.use(requireAuth, requireRole('recruiter'));

const count = (rows: { k: string }[]) => {
  const m = new Map<string, number>();
  for (const x of rows) m.set(x.k, (m.get(x.k) || 0) + 1);
  return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
};

// ---------- Overview ----------
// Candidate-wide dashboard numbers are the same for every recruiter: compute them once per
// candidate-pool change (or every 30 s) instead of once per recruiter per page load.
let gCache: { at: number; version: number; data: any } | null = null;
let gLoading: Promise<any> | null = null;
async function globalStats() {
  if (gCache && gCache.version === candidatePoolVersion() && Date.now() - gCache.at < 30_000) return gCache.data;
  if (gLoading) return gLoading;
  const v = candidatePoolVersion();
  gLoading = (async () => {
    const [cands, pc] = await Promise.all([getCandidatePool(), placementCounts()]);
    const data = {
      candidates: cands.length,
      byState: count(cands.map((c) => ({ k: c.state || 'Unknown' }))),
      byRegion: count(cands.map((c) => ({ k: regionOf(c.state) }))),
      topSkills: count(cands.flatMap((c) => c.skills.map((s) => ({ k: s.name })))).slice(0, 10),
      placementSummary: [
        { name: 'Not placed yet', value: Math.max(0, pc.total - pc.placedOpen - pc.placedClosed) },
        { name: 'Placed · open to offers', value: pc.placedOpen },
        { name: 'Placed · not looking', value: pc.placedClosed },
      ],
    };
    gCache = { at: Date.now(), version: v, data };
    return data;
  })().finally(() => {
    gLoading = null;
  });
  return gLoading;
}
r.get(
  '/overview',
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    // Platform-wide numbers are shared by every recruiter, so they are cached (see globalStats).
    // Recruiter-specific counts in one query; lists 4 at a time (Supabase's session pooler has ~15 connections).
    const g = await globalStats();
    const c: any = await db.get(
      `SELECT
         (SELECT COUNT(*) FROM jd_analyses a JOIN jds j ON j.id = a.jd_id WHERE j.recruiter_id = $1) AS jd_analyses,
         (SELECT COUNT(*) FROM jds WHERE recruiter_id = $1) AS jds,
         (SELECT COUNT(*) FROM shortlists WHERE recruiter_id = $1) AS shortlists,
         (SELECT COUNT(DISTINCT mr.candidate_id) FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id WHERE s.recruiter_id = $1 AND mr.status NOT IN ('matched','rejected')) AS shortlisted,
         (SELECT COUNT(*) FROM interviews WHERE recruiter_id = $1 AND status IN ('invited','scheduled')) AS pending_interviews`,
      [me]
    );
    const [jdAnalyses, jds, shortlists, shortlisted, pendingInterviews] = ['jd_analyses', 'jds', 'shortlists', 'shortlisted', 'pending_interviews'].map((k) => Number(c?.[k] || 0));
    const [pipeline, recentJds, activities, upcoming] = await Promise.all([
      db.all(`SELECT mr.status AS k FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id WHERE s.recruiter_id = $1 AND mr.eligible = 1`, [me]),
      db.all(
        `SELECT j.id, j.title, j.status, j.created_at, a.engine, (SELECT COUNT(*) FROM shortlists s WHERE s.jd_id = j.id) AS shortlists
           FROM jds j LEFT JOIN jd_analyses a ON a.jd_id = j.id WHERE j.recruiter_id = $1 ORDER BY j.created_at DESC LIMIT 5`,
        [me]
      ),
      db.all(`SELECT * FROM activities WHERE user_id = $1 ORDER BY created_at DESC LIMIT 8`, [me]),
      db.all(
        `SELECT i.*, u.full_name, s.requirements_snapshot FROM interviews i JOIN users u ON u.id = i.candidate_id JOIN match_results mr ON mr.id = i.match_result_id JOIN shortlists s ON s.id = mr.shortlist_id
          WHERE i.recruiter_id = $1 AND i.status IN ('invited','scheduled') ORDER BY i.scheduled_date LIMIT 5`,
        [me]
      ),
    ]);
    const statusCounts = Object.fromEntries(STATUS_FLOW.map((s) => [s, 0]));
    for (const p of pipeline) statusCounts[p.k] = (statusCounts[p.k] || 0) + 1;
    res.json({
      placementSummary: g.placementSummary,
      totals: { candidates: g.candidates, jdAnalyses, jds, shortlists, shortlisted, pendingInterviews },
      byState: g.byState,
      byRegion: g.byRegion,
      topSkills: g.topSkills,
      pipeline: STATUS_FLOW.map((s) => ({ status: s, label: STATUS_LABEL[s], value: statusCounts[s] || 0 })),
      recentJds: recentJds.map((j) => ({ id: j.id, title: j.title, status: j.status, createdAt: j.created_at, engine: j.engine, shortlists: Number(j.shortlists) })),
      activities: activities.map(mapActivity),
      upcomingInterviews: upcoming.map((i) => ({ ...mapInterview(i), candidateName: i.full_name, jobTitle: fromJson<any>(i.requirements_snapshot, {}).jobTitle })),
    });
  })
);

r.get(
  '/activities',
  ah(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(`SELECT * FROM activities WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`, [uid(req)]);
    res.json({ activities: rows.map(mapActivity) });
  })
);

// ---------- Profile ----------
r.get(
  '/profile',
  ah(async (req, res) => {
    const db = await getDb();
    const u = await db.get(`SELECT full_name, email FROM users WHERE id = $1`, [uid(req)]);
    if (!u) throw new HttpError(404, 'Account not found');
    const p = (await db.get(`SELECT * FROM recruiter_profiles WHERE user_id = $1`, [uid(req)])) || {};
    res.json({
      profile: {
        fullName: u.full_name, email: u.email, company: p.company || '', designation: p.designation || '', phone: p.phone || '', city: p.city || '', state: p.state || '',
        website: p.website || '', linkedinUrl: p.linkedin_url || '', industry: p.industry || '', about: p.about || '',
      },
    });
  })
);
r.put(
  '/profile',
  ah(async (req, res) => {
    const b = z
      .object({
        fullName: z.string().trim().min(2).max(100),
        company: z.string().trim().min(2, 'Company is required').max(120),
        designation: z.string().trim().max(120).optional().default(''),
        phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9 -]{7,15}$/, 'Enter a valid phone number')]).optional().default(''),
        city: z.string().trim().max(80).optional().default(''),
        state: z.string().trim().max(80).optional().default(''),
        website: z.union([z.literal(''), z.string().trim().max(500).url('Enter a valid URL')]).optional().default(''),
        linkedinUrl: z.union([z.literal(''), z.string().trim().max(500).url('Enter a valid URL')]).optional().default(''),
        industry: z.string().trim().max(120).optional().default(''),
        about: z.string().trim().max(2000).optional().default(''),
      })
      .parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE users SET full_name = $1 WHERE id = $2`, [b.fullName, uid(req)]);
    await db.run(`UPDATE recruiter_profiles SET company=$1, designation=$2, phone=$3, city=$4, state=$5, website=$6, linkedin_url=$7, industry=$8, about=$9, updated_at=$10 WHERE user_id=$11`, [
      b.company, b.designation || null, b.phone || null, b.city || null, b.state || null, b.website || null, b.linkedinUrl || null, b.industry || null, b.about || null, now(), uid(req),
    ]);
    await logActivity(uid(req), 'profile', 'Recruiter profile updated');
    res.json({ ok: true });
  })
);

// ---------- Candidate database & regional discovery ----------
r.get(
  '/candidates',
  ah(async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    const list = (v?: string) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
    const skills = list(q.skills).map(canonicalSkill);
    const states = list(q.states);
    const regions = list(q.regions);
    const cities = list(q.cities).map((c) => c.toLowerCase());
    const minEdu = (q.education || '') as EduLevel | '';
    const minIntern = q.minInternships ? Number(q.minInternships) : 0;
    const minYears = q.minYears ? Number(q.minYears) : 0;
    const needCert = q.hasCertification === '1';
    const evidenceOnly = q.evidence === '1';
    const workMode = q.workMode || '';
    const prefLoc = (q.preferredLocation || '').toLowerCase();
    const text = (q.q || '').trim().toLowerCase();

    let all = await getCandidatePool();
    const facets = { states: count(all.map((c) => ({ k: c.state || 'Unknown' }))), regions: count(all.map((c) => ({ k: regionOf(c.state) }))) };
    all = all.filter((c) => {
      if (states.length && !states.includes(c.state || '')) return false;
      if (regions.length && !regions.includes(regionOf(c.state))) return false;
      if (cities.length && !cities.includes((c.city || '').toLowerCase())) return false;
      if (minEdu && !c.education.some((e) => EDU_LEVELS[degreeLevel(e.degree)] >= EDU_LEVELS[minEdu])) return false;
      const x = experienceSummary(c);
      if (minIntern && x.internshipCount < minIntern) return false;
      if (minYears && x.years < minYears) return false;
      if (needCert && !c.certifications.length) return false;
      if (workMode && c.preferences.workModes.length && !c.preferences.workModes.includes(workMode)) return false;
      if (prefLoc && ![...c.preferences.preferredCities, ...c.preferences.preferredStates, c.city || '', c.state || ''].some((p) => p.toLowerCase().includes(prefLoc))) return false;
      for (const s of skills) {
        const ev = collectSkillEvidence(c, s);
        if (evidenceOnly ? !ev.some(isDemonstrated) : !ev.some((e) => e.sourceType !== 'education')) return false;
      }
      if (text) {
        const hay = `${c.fullName} ${c.headline || ''} ${c.city || ''} ${c.state || ''} ${c.skills.map((s) => s.name).join(' ')} ${c.education.map((e) => `${e.degree} ${e.specialization} ${e.institution}`).join(' ')} ${c.projects.map((p) => p.title + ' ' + p.description).join(' ')} ${c.resumeText || ''}`.toLowerCase();
        if (!text.split(/\s+/).every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    // Sort cheaply on the bundles, then build the (more expensive) cards only for one page.
    const sort = q.sort || 'name';
    if (sort === 'projects') all = [...all].sort((a, b) => b.projects.length - a.projects.length);
    else if (sort === 'experience') {
      const yrs = new Map(all.map((c) => [c.id, experienceSummary(c).years]));
      all = [...all].sort((a, b) => (yrs.get(b.id) || 0) - (yrs.get(a.id) || 0));
    } else if (sort === 'recent') all = [...all].sort((a, b) => (b.education[0]?.graduationYear || 0) - (a.education[0]?.graduationYear || 0));
    const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 50));
    const pages = Math.max(1, Math.ceil(all.length / pageSize));
    const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
    const slice = all.slice((page - 1) * pageSize, page * pageSize);
    const placements = await getPlacements(slice.map((c) => c.id), uid(req));
    const cards = slice.map((c) => {
      const x = experienceSummary(c);
      return {
        ...candidateCard(c),
        placement: placements.get(c.id),
        experienceYears: x.years,
        skillEvidence: skills.map((s) => ({ skill: s, demonstrated: collectSkillEvidence(c, s).some(isDemonstrated) })),
        hiddenSkillCount: detectHiddenSkills(c).length,
      };
    });
    res.json({ total: all.length, page, pages, pageSize, candidates: cards, facets });
  })
);

async function assertCanView(candidateId: string, me: string) {
  const db = await getDb();
  const u = await db.get(`SELECT u.id, p.visibility FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE u.id = $1 AND u.role = 'candidate'`, [candidateId]);
  if (!u) throw new HttpError(404, 'Candidate not found');
  if (u.visibility === 'hidden') {
    const inPipeline = await db.get(`SELECT mr.id FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id WHERE mr.candidate_id = $1 AND s.recruiter_id = $2 AND mr.status <> 'matched'`, [candidateId, me]);
    if (!inPipeline) throw new HttpError(404, 'This candidate has hidden their profile');
  }
}

r.get(
  '/candidates/:id',
  ah(async (req, res) => {
    const me = uid(req);
    await assertCanView(req.params.id, me);
    const db = await getDb();
    const [c] = await loadBundles({ ids: [req.params.id], includeHidden: true });
    const p = await db.get(`SELECT resume_name, other_links FROM candidate_profiles WHERE user_id = $1`, [c.id]);
    const matches = await db.all(
      `SELECT mr.*, s.name AS shortlist_name, s.jd_id, s.requirements_snapshot FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id
        WHERE mr.candidate_id = $1 AND s.recruiter_id = $2 ORDER BY mr.created_at DESC`,
      [c.id, me]
    );
    const notes = await db.all(`SELECT * FROM recruiter_notes WHERE recruiter_id = $1 AND candidate_id = $2 ORDER BY created_at DESC`, [me, c.id]);
    const history = await db.all(`SELECT * FROM status_history WHERE recruiter_id = $1 AND candidate_id = $2 ORDER BY created_at DESC`, [me, c.id]);
    const interviews = await db.all(`SELECT * FROM interviews WHERE recruiter_id = $1 AND candidate_id = $2 ORDER BY created_at DESC`, [me, c.id]);
    const x = experienceSummary(c);
    // Contact details, gender and date of birth are deliberately not returned.
    res.json({
      candidate: { ...c, email: undefined, resumeName: p?.resume_name || null, otherLinks: fromJson(p?.other_links, []), region: regionOf(c.state), experience: x },
      hiddenSkills: detectHiddenSkills(c),
      placement: await getPlacement(c.id, me),
      matches: matches.map((m) => ({ ...parseMatchRow(m), shortlistName: m.shortlist_name, jdId: m.jd_id, jobTitle: fromJson<any>(m.requirements_snapshot, {}).jobTitle })),
      notes: notes.map((n) => ({ id: n.id, body: n.body, createdAt: n.created_at })),
      history: history.map((h) => ({ id: h.id, matchId: h.match_result_id, from: h.from_status, to: h.to_status, note: h.note, createdAt: h.created_at })),
      interviews: interviews.map(mapInterview),
    });
  })
);

// GitHub evidence check: does each GitHub link exist, and do its languages match the claims?
r.post(
  '/candidates/:id/verify-links',
  ah(async (req, res) => {
    await assertCanView(req.params.id, uid(req));
    res.json(await verifyCandidateLinks(req.params.id));
  })
);

r.get(
  '/candidates/:id/resume',
  ah(async (req, res) => {
    await assertCanView(req.params.id, uid(req));
    const db = await getDb();
    const p = await db.get(`SELECT resume_path, resume_name FROM candidate_profiles WHERE user_id = $1`, [req.params.id]);
    if (!p?.resume_path) throw new HttpError(404, 'This candidate has not uploaded a resume');
    await sendStoredFile(res, 'resumes', p.resume_path, p.resume_name || 'resume');
  })
);

r.post(
  '/candidates/:id/notes',
  ah(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().min(1, 'Note cannot be empty').max(2000) }).parse(req.body);
    await assertCanView(req.params.id, uid(req));
    const db = await getDb();
    const note = { id: id(), body, createdAt: now() };
    await db.run(`INSERT INTO recruiter_notes (id, recruiter_id, candidate_id, body, created_at) VALUES ($1,$2,$3,$4,$5)`, [note.id, uid(req), req.params.id, body, note.createdAt]);
    res.status(201).json({ note });
  })
);

r.delete(
  '/notes/:noteId',
  ah(async (req, res) => {
    const db = await getDb();
    const out = await db.run(`DELETE FROM recruiter_notes WHERE id = $1 AND recruiter_id = $2`, [req.params.noteId, uid(req)]);
    if (!out.changes) throw new HttpError(404, 'Note not found');
    res.json({ ok: true });
  })
);

r.post(
  '/candidates/:id/message',
  ah(async (req, res) => {
    const b = z
      .object({ kind: z.enum(['info_request', 'message']), subject: z.string().trim().min(3, 'Add a subject').max(120), body: z.string().trim().min(10, 'Message should be at least 10 characters').max(2000) })
      .parse(req.body);
    await assertCanView(req.params.id, uid(req));
    const db = await getDb();
    const cand = await db.get(`SELECT full_name FROM users WHERE id = $1`, [req.params.id]);
    const convId = await ensureConversation(uid(req), req.params.id, b.subject);
    const text = b.kind === 'info_request' ? `Additional information requested — ${b.subject}\n\n${b.body}` : `${b.subject}\n\n${b.body}`;
    await sendMessage(convId, uid(req), req.params.id, text, req, b.kind === 'info_request' ? { type: 'info_request', title: `Additional information requested: ${b.subject}`, forceNotify: true } : { forceNotify: true });
    await logActivity(req.params.id, b.kind === 'info_request' ? 'info_request' : 'recruiter_message', b.kind === 'info_request' ? 'A recruiter requested additional information' : 'New message from a recruiter');
    await logActivity(uid(req), 'message', `${b.kind === 'info_request' ? 'Requested information from' : 'Messaged'} ${cand?.full_name}: ${b.subject}`);
    res.json({ ok: true, conversationId: convId });
  })
);

// ---------- Job descriptions ----------
const mapJd = (j: any) => ({
  id: j.id, title: j.title, source: j.source, fileName: j.file_name, mime: j.mime, status: j.status, createdAt: j.created_at, updatedAt: j.updated_at,
  engine: j.engine ?? undefined, shortlists: j.shortlists !== undefined ? Number(j.shortlists) : undefined, requirementCount: j.data ? fromJson<any>(j.data, { requirements: [] }).requirements.length : undefined,
});

async function ownedJd(jdId: string, me: string) {
  const db = await getDb();
  const j = await db.get(`SELECT * FROM jds WHERE id = $1 AND recruiter_id = $2`, [jdId, me]);
  if (!j) throw new HttpError(404, 'Job description not found');
  return j;
}

r.get(
  '/jds',
  ah(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT j.*, a.engine, a.data, (SELECT COUNT(*) FROM shortlists s WHERE s.jd_id = j.id) AS shortlists FROM jds j LEFT JOIN jd_analyses a ON a.jd_id = j.id
        WHERE j.recruiter_id = $1 ORDER BY j.created_at DESC`,
      [uid(req)]
    );
    res.json({ jds: rows.map(mapJd) });
  })
);

r.post(
  '/jds/upload',
  uploadJd.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a PDF, DOCX or TXT file');
    assertFileContent(req.file.originalname, req.file.buffer);
    let text = '';
    try {
      text = (await extractText(req.file.buffer, req.file.originalname)).replace(/\u0000/g, '').trim();
    } catch (e: any) {
      throw new HttpError(422, `Could not read the document: ${e.message || 'unknown error'}`);
    }
    if (text.length < 30) throw new HttpError(422, 'No readable text found. If this is a scanned PDF, paste the JD text instead.');
    const db = await getDb();
    const jid = id();
    const stored = await storeFile('jds', req.file.originalname, req.file.buffer);
    const title = (req.body?.title || path.basename(req.file.originalname, path.extname(req.file.originalname))).toString().slice(0, 140);
    await db.run(`INSERT INTO jds (id, recruiter_id, title, source, file_name, file_path, mime, raw_text, status, created_at, updated_at) VALUES ($1,$2,$3,'upload',$4,$5,$6,$7,'uploaded',$8,$8)`, [
      jid, uid(req), title, req.file.originalname, stored, req.file.mimetype, text, now(),
    ]);
    await logActivity(uid(req), 'jd_uploaded', `Uploaded JD "${req.file.originalname}"`, { jdId: jid });
    res.status(201).json({ jd: { id: jid, title, fileName: req.file.originalname, text, status: 'uploaded' } });
  })
);

r.post(
  '/jds/text',
  ah(async (req, res) => {
    const b = z.object({ title: z.string().trim().min(2, 'Give this JD a title').max(140), text: z.string().trim().min(50, 'Paste the full job description (at least 50 characters)').max(50000) }).parse(req.body);
    const db = await getDb();
    const jid = id();
    await db.run(`INSERT INTO jds (id, recruiter_id, title, source, raw_text, status, created_at, updated_at) VALUES ($1,$2,$3,'paste',$4,'uploaded',$5,$5)`, [jid, uid(req), b.title, b.text, now()]);
    await logActivity(uid(req), 'jd_uploaded', `Added JD "${b.title}" (pasted text)`, { jdId: jid });
    res.status(201).json({ jd: { id: jid, title: b.title, text: b.text, status: 'uploaded' } });
  })
);

r.get(
  '/jds/:id',
  ah(async (req, res) => {
    const j = await ownedJd(req.params.id, uid(req));
    const db = await getDb();
    const analysis = await getAnalysis(j.id);
    const shortlists = await db.all(`SELECT * FROM shortlists WHERE jd_id = $1 ORDER BY created_at DESC`, [j.id]);
    res.json({
      jd: { ...mapJd(j), text: j.raw_text },
      analysis,
      shortlists: shortlists.map((s) => ({ id: s.id, name: s.name, totalScreened: s.total_screened, eligibleCount: s.eligible_count, createdAt: s.created_at, engine: s.engine })),
      llm: llmInfo(),
    });
  })
);

r.put(
  '/jds/:id',
  ah(async (req, res) => {
    const j = await ownedJd(req.params.id, uid(req));
    const b = z.object({ title: z.string().trim().min(2).max(140), text: z.string().trim().min(50).max(50000) }).parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE jds SET title = $1, raw_text = $2, updated_at = $3 WHERE id = $4`, [b.title, b.text, now(), j.id]);
    res.json({ ok: true });
  })
);

r.get(
  '/jds/:id/file',
  ah(async (req, res) => {
    const j = await ownedJd(req.params.id, uid(req));
    if (!j.file_path) throw new HttpError(404, 'This JD was pasted as text; there is no original file');
    await sendStoredFile(res, 'jds', j.file_path, j.file_name || 'job-description');
  })
);

r.delete(
  '/jds/:id',
  ah(async (req, res) => {
    const j = await ownedJd(req.params.id, uid(req));
    const db = await getDb();
    await db.run(`DELETE FROM jds WHERE id = $1`, [j.id]);
    await deleteStoredFile('jds', j.file_path);
    await logActivity(uid(req), 'jd_deleted', `Deleted JD "${j.title}"`);
    res.json({ ok: true });
  })
);

r.post(
  '/jds/:id/analyze',
  ah(async (req, res) => {
    const j = await ownedJd(req.params.id, uid(req));
    const result = await analyzeJD(j.raw_text, j.title);
    const db = await getDb();
    const ts = now();
    const exists = await db.get(`SELECT jd_id FROM jd_analyses WHERE jd_id = $1`, [j.id]);
    if (exists) await db.run(`UPDATE jd_analyses SET data=$1, engine=$2, model=$3, warnings=$4, edited=0, updated_at=$5 WHERE jd_id=$6`, [toJson(result.analysis), result.engine, result.model, toJson(result.warnings), ts, j.id]);
    else await db.run(`INSERT INTO jd_analyses (jd_id, data, engine, model, warnings, edited, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,0,$6,$6)`, [j.id, toJson(result.analysis), result.engine, result.model, toJson(result.warnings), ts]);
    await db.run(`UPDATE jds SET status = CASE WHEN status = 'matched' THEN 'matched' ELSE 'analyzed' END, updated_at = $1 WHERE id = $2`, [ts, j.id]);
    await logActivity(uid(req), 'jd_analyzed', `Analyzed JD "${j.title}" — ${result.analysis.requirements.length} requirements (${result.engine === 'llm' ? 'LLM ' + result.model : 'rule-based engine'})`, { jdId: j.id });
    res.json({ analysis: await getAnalysis(j.id) });
  })
);

r.put(
  '/jds/:id/analysis',
  ah(async (req, res) => {
    const j = await ownedJd(req.params.id, uid(req));
    const existing = await getAnalysis(j.id);
    if (!existing) throw new HttpError(400, 'Analyze the JD first');
    const analysis = sanitizeAnalysis(req.body?.analysis);
    if (!analysis.requirements.length) throw new HttpError(400, 'Keep at least one requirement');
    const db = await getDb();
    await db.run(`UPDATE jd_analyses SET data = $1, edited = 1, updated_at = $2 WHERE jd_id = $3`, [toJson(analysis), now(), j.id]);
    await logActivity(uid(req), 'jd_edited', `Reviewed and edited requirements for "${analysis.jobTitle}"`, { jdId: j.id });
    res.json({ analysis: await getAnalysis(j.id) });
  })
);

r.post(
  '/jds/:id/match',
  ah(async (req, res) => {
    const out = await runMatching(req.params.id, uid(req), 20);
    res.status(201).json(out);
  })
);

// ---------- Shortlists ----------
r.get(
  '/shortlists',
  ah(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT s.*, j.title AS jd_title,
              (SELECT COUNT(*) FROM match_results m WHERE m.shortlist_id = s.id AND m.eligible = 1 AND m.status NOT IN ('matched')) AS in_progress
         FROM shortlists s JOIN jds j ON j.id = s.jd_id WHERE s.recruiter_id = $1 ORDER BY s.created_at DESC`,
      [uid(req)]
    );
    res.json({
      shortlists: rows.map((s) => ({ id: s.id, name: s.name, jdId: s.jd_id, jdTitle: s.jd_title, totalScreened: s.total_screened, eligibleCount: s.eligible_count, returned: Math.min(20, s.eligible_count), inProgress: Number(s.in_progress), engine: s.engine, createdAt: s.created_at })),
    });
  })
);

r.get(
  '/shortlists/:id',
  ah(async (req, res) => {
    const db = await getDb();
    const s = await db.get(`SELECT s.*, j.title AS jd_title FROM shortlists s JOIN jds j ON j.id = s.jd_id WHERE s.id = $1 AND s.recruiter_id = $2`, [req.params.id, uid(req)]);
    if (!s) throw new HttpError(404, 'Shortlist not found');
    const rows = await db.all(`SELECT * FROM match_results WHERE shortlist_id = $1 ORDER BY eligible DESC, rank, score DESC`, [s.id]);
    const bundles = await loadBundles({ ids: rows.map((r) => r.candidate_id), includeHidden: true });
    const byId = new Map(bundles.map((b) => [b.id, b]));
    const placements = await getPlacements(bundles.map((b) => b.id), uid(req));
    const entries = rows
      .filter((r) => byId.has(r.candidate_id))
      .map((r) => {
        const m = parseMatchRow(r);
        const c = byId.get(r.candidate_id)!;
        const mand = m.requirements.filter((x) => x.priority === 'mandatory' && x.status !== 'review');
        const pref = m.requirements.filter((x) => x.priority === 'preferred' && x.status !== 'review');
        return {
          ...m,
          candidate: { ...candidateCard(c), experienceYears: experienceSummary(c).years, placement: placements.get(c.id) },
          mandatory: { met: mand.filter((x) => x.satisfied).length, total: mand.length },
          preferred: { met: pref.filter((x) => x.satisfied).length, total: pref.length },
          missing: m.requirements.filter((x) => !x.satisfied && x.status !== 'review').map((x) => ({ label: x.label, priority: x.priority })),
          evidenceSources: [...new Set(m.requirements.flatMap((x) => x.evidence.filter(isDemonstrated).map((e) => e.evidenceType)))],
        };
      });
    res.json({
      shortlist: { id: s.id, name: s.name, jdId: s.jd_id, jdTitle: s.jd_title, totalScreened: s.total_screened, eligibleCount: s.eligible_count, engine: s.engine, createdAt: s.created_at, requirements: fromJson<any>(s.requirements_snapshot, {}) },
      ranked: entries.filter((e) => e.eligible),
      nearMisses: entries.filter((e) => !e.eligible),
    });
  })
);

r.delete(
  '/shortlists/:id',
  ah(async (req, res) => {
    const db = await getDb();
    const out = await db.run(`DELETE FROM shortlists WHERE id = $1 AND recruiter_id = $2`, [req.params.id, uid(req)]);
    if (!out.changes) throw new HttpError(404, 'Shortlist not found');
    res.json({ ok: true });
  })
);

// ---------- Match entries & pipeline ----------
r.get(
  '/matches/:id',
  ah(async (req, res) => {
    const row = await getOwnedMatch(req.params.id, uid(req));
    const db = await getDb();
    const history = await db.all(`SELECT * FROM status_history WHERE match_result_id = $1 ORDER BY created_at DESC`, [row.id]);
    const interviews = await db.all(`SELECT * FROM interviews WHERE match_result_id = $1 ORDER BY created_at DESC`, [row.id]);
    res.json({
      match: { ...parseMatchRow(row), candidateName: row.candidate_name, jdId: row.jd_id, jobTitle: fromJson<any>(row.requirements_snapshot, {}).jobTitle },
      history: history.map((h) => ({ id: h.id, from: h.from_status, to: h.to_status, note: h.note, createdAt: h.created_at })),
      interviews: interviews.map(mapInterview),
    });
  })
);

r.post(
  '/matches/:id/status',
  ah(async (req, res) => {
    const b = z.object({ status: z.enum(STATUS_FLOW as unknown as [PipelineStatus, ...PipelineStatus[]]), note: z.string().trim().max(1000).optional() }).parse(req.body);
    const out = await changeStatus(req.params.id, uid(req), b.status, b.note);
    res.json(out);
  })
);

// ---------- Interviews ----------
const interviewSchema = z.object({
  date: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')]).optional(),
  time: z.union([z.literal(''), z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time')]).optional(),
  durationMin: z.coerce.number().int().min(10).max(480).default(45),
  mode: z.enum(['video', 'phone', 'onsite']).default('video'),
  meetingLink: z.union([z.literal(''), z.string().trim().max(500).url('Enter a valid meeting link')]).optional(),
  location: z.string().trim().max(200).optional(),
  message: z.string().trim().max(1000).optional(),
});

const scheduleText = (b: { date?: string; time?: string; mode: string; meetingLink?: string; location?: string }) =>
  [b.date && `Date: ${b.date}${b.time ? ` at ${b.time}` : ''}`, `Mode: ${b.mode === 'onsite' ? 'On-site' : b.mode === 'phone' ? 'Phone' : 'Video call'}`, b.meetingLink && `Link: ${b.meetingLink}`, b.location && `Location: ${b.location}`]
    .filter(Boolean)
    .join(' · ');

r.get(
  '/interviews',
  ah(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT i.*, u.full_name, s.requirements_snapshot, s.id AS shortlist_id, mr.status AS pipeline_status FROM interviews i JOIN users u ON u.id = i.candidate_id
         JOIN match_results mr ON mr.id = i.match_result_id JOIN shortlists s ON s.id = mr.shortlist_id
        WHERE i.recruiter_id = $1 ORDER BY CASE WHEN i.scheduled_date IS NULL THEN 1 ELSE 0 END, i.scheduled_date, i.scheduled_time`,
      [uid(req)]
    );
    res.json({
      interviews: rows.map((i) => ({ ...mapInterview(i), candidateName: i.full_name, jobTitle: fromJson<any>(i.requirements_snapshot, {}).jobTitle, shortlistId: i.shortlist_id, pipelineStatus: i.pipeline_status, feedback: i.feedback, rating: i.rating })),
    });
  })
);

r.post(
  '/interviews',
  ah(async (req, res) => {
    const b = interviewSchema.extend({ matchId: z.string().min(1) }).parse(req.body);
    const me = uid(req);
    const row = await getOwnedMatch(b.matchId, me);
    if (['selected', 'rejected'].includes(row.status)) throw new HttpError(409, 'This candidate already has a final decision');
    const db = await getDb();
    const open = await db.get(`SELECT id FROM interviews WHERE match_result_id = $1 AND status IN ('invited','scheduled')`, [row.id]);
    if (open) throw new HttpError(409, 'An interview is already open for this candidate — update it instead');
    const scheduled = !!(b.date && b.time);
    const iid = id();
    const ts = now();
    await db.run(
      `INSERT INTO interviews (id, match_result_id, recruiter_id, candidate_id, scheduled_date, scheduled_time, duration_min, mode, meeting_link, location, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)`,
      [iid, row.id, me, row.candidate_id, b.date || null, b.time || null, b.durationMin, b.mode, b.meetingLink || null, b.location || null, scheduled ? 'scheduled' : 'invited', ts]
    );
    const extra = [b.message, scheduleText(b)].filter(Boolean).join(' ');
    if (STATUS_FLOW.indexOf(row.status) < STATUS_FLOW.indexOf('interview_invited')) await changeStatus(row.id, me, 'interview_invited', undefined, scheduled ? undefined : extra);
    if (scheduled) await changeStatus(row.id, me, 'interview_scheduled', undefined, extra);
    const i = await db.get(`SELECT * FROM interviews WHERE id = $1`, [iid]);
    res.status(201).json({ interview: mapInterview(i) });
  })
);

r.patch(
  '/interviews/:id',
  ah(async (req, res) => {
    const me = uid(req);
    const b = interviewSchema
      .partial()
      .extend({ status: z.enum(['invited', 'scheduled', 'completed', 'cancelled']).optional(), feedback: z.string().trim().max(3000).optional(), rating: z.coerce.number().int().min(1).max(5).optional().nullable() })
      .parse(req.body);
    const db = await getDb();
    const i = await db.get(`SELECT * FROM interviews WHERE id = $1 AND recruiter_id = $2`, [req.params.id, me]);
    if (!i) throw new HttpError(404, 'Interview not found');
    const next = {
      date: b.date !== undefined ? b.date || null : i.scheduled_date,
      time: b.time !== undefined ? b.time || null : i.scheduled_time,
      durationMin: b.durationMin ?? i.duration_min,
      mode: b.mode ?? i.mode,
      meetingLink: b.meetingLink !== undefined ? b.meetingLink || null : i.meeting_link,
      location: b.location !== undefined ? b.location || null : i.location,
      feedback: b.feedback !== undefined ? b.feedback : i.feedback,
      rating: b.rating !== undefined ? b.rating : i.rating,
    };
    let status: string = b.status || i.status;
    if (!b.status && i.status === 'invited' && next.date && next.time) status = 'scheduled';
    if (status === 'scheduled' && !(next.date && next.time)) throw new HttpError(400, 'Set a date and time to schedule the interview');
    await db.run(
      `UPDATE interviews SET scheduled_date=$1, scheduled_time=$2, duration_min=$3, mode=$4, meeting_link=$5, location=$6, status=$7, feedback=$8, rating=$9, updated_at=$10 WHERE id=$11`,
      [next.date, next.time, next.durationMin, next.mode, next.meetingLink, next.location, status, next.feedback, next.rating, now(), i.id]
    );
    const mr = await getOwnedMatch(i.match_result_id, me);
    const details = scheduleText({ date: next.date || undefined, time: next.time || undefined, mode: next.mode, meetingLink: next.meetingLink || undefined, location: next.location || undefined });
    if (status === 'scheduled' && mr.status === 'interview_invited') await changeStatus(mr.id, me, 'interview_scheduled', undefined, details);
    else if (status === 'scheduled' && mr.status === 'interview_scheduled' && (b.date || b.time || b.meetingLink)) {
      await notify(i.candidate_id, 'interview_scheduled', 'Your interview has been rescheduled', `Updated interview details — ${details}`, { matchId: mr.id });
    }
    if (status === 'completed' && ['interview_invited', 'interview_scheduled'].includes(mr.status)) await changeStatus(mr.id, me, 'interview_completed', b.feedback ? 'Feedback recorded' : undefined);
    if (status === 'cancelled' && i.status !== 'cancelled') {
      await notify(i.candidate_id, 'status_update', 'Your interview has been cancelled', 'The recruiter cancelled the scheduled interview. They may reach out with a new time.', { matchId: mr.id });
      await logActivity(me, 'interview', `Cancelled interview with ${mr.candidate_name}`);
    }
    if (b.feedback && b.feedback !== i.feedback) await logActivity(me, 'interview', `Added interview feedback for ${mr.candidate_name}`);
    const out = await db.get(`SELECT * FROM interviews WHERE id = $1`, [i.id]);
    if (!out) throw new HttpError(404, 'Interview not found');
    res.json({ interview: { ...mapInterview(out), feedback: out.feedback, rating: out.rating } });
  })
);

// ---------- AI recruiter assistant ----------
r.post(
  '/assistant',
  ah(async (req, res) => {
    const b = z.object({ query: z.string().trim().min(3, 'Ask a question about your candidates').max(500), shortlistId: z.string().optional().nullable() }).parse(req.body);
    const me = uid(req);
    const db = await getDb();
    const { filters, engine, model, warning } = await interpretQuery(b.query);
    const chips = describeFilters(filters);
    let shortlist: any = null;
    if (filters.intent !== 'search' || b.shortlistId) {
      shortlist = b.shortlistId
        ? await db.get(`SELECT s.*, j.title AS jd_title FROM shortlists s JOIN jds j ON j.id = s.jd_id WHERE s.id = $1 AND s.recruiter_id = $2`, [b.shortlistId, me])
        : await db.get(`SELECT s.*, j.title AS jd_title FROM shortlists s JOIN jds j ON j.id = s.jd_id WHERE s.recruiter_id = $1 ORDER BY s.created_at DESC LIMIT 1`, [me]);
    }
    const scopeRows = shortlist ? await db.all(`SELECT * FROM match_results WHERE shortlist_id = $1 ORDER BY eligible DESC, rank`, [shortlist.id]) : [];
    const matchMap = new Map(scopeRows.map((r) => [r.candidate_id, parseMatchRow(r)]));

    let results: { candidateId: string; reasons: string[] }[] = [];
    let answer = '';
    if (filters.intent === 'mandatory_check') {
      if (!shortlist) answer = 'Generate a shortlist from a JD first — mandatory requirements come from an analyzed JD.';
      else {
        const eligible = scopeRows.filter((r) => r.eligible);
        results = eligible.map((r) => ({ candidateId: r.candidate_id, reasons: [`Meets all mandatory requirements of "${shortlist.jd_title}" (rank #${r.rank}, score ${Number(r.score).toFixed(1)})`] }));
        answer = `${eligible.length} candidate${eligible.length === 1 ? '' : 's'} satisfy every mandatory requirement of "${shortlist.jd_title}" (${shortlist.total_screened} screened).`;
      }
    } else {
      let pool: CandidateBundle[] = await getCandidatePool();
      if (shortlist && b.shortlistId) pool = pool.filter((c) => matchMap.has(c.id));
      const hits = applyFilters(pool, filters);
      results = hits;
      if (filters.intent === 'compare') {
        const n = filters.compareTop || 5;
        const base = shortlist ? scopeRows.filter((r) => r.eligible).map((r) => r.candidate_id) : hits.map((h) => h.candidateId);
        const filtered = chips.length > 1 ? base.filter((idv) => hits.some((h) => h.candidateId === idv)) : base;
        results = filtered.slice(0, n).map((cid) => ({ candidateId: cid, reasons: hits.find((h) => h.candidateId === cid)?.reasons || [`Rank #${matchMap.get(cid)?.rank ?? '–'} in "${shortlist?.jd_title || 'search'}"`] }));
        answer = results.length >= 2 ? `Prepared a comparison of the top ${results.length} candidate${results.length === 1 ? '' : 's'}${shortlist ? ` from "${shortlist.name}"` : ''}.` : 'Not enough candidates to compare — generate a shortlist or broaden the query.';
      } else {
        answer = hits.length ? `Found ${hits.length} candidate${hits.length === 1 ? '' : 's'} in the database matching your query.` : 'No candidates in the database match all of these filters. Try removing a filter.';
      }
    }
    const bundles = await loadBundles({ ids: results.map((r) => r.candidateId), includeHidden: false });
    const byId = new Map(bundles.map((c) => [c.id, c]));
    await logActivity(me, 'assistant', `AI assistant: "${b.query.slice(0, 80)}" → ${results.length} result(s)`);
    res.json({
      query: b.query,
      engine,
      model,
      warning,
      intent: filters.intent,
      filters,
      chips,
      answer,
      shortlist: shortlist ? { id: shortlist.id, name: shortlist.name, jdTitle: shortlist.jd_title } : null,
      results: results
        .filter((r) => byId.has(r.candidateId))
        .slice(0, 50)
        .map((r) => ({ candidate: candidateCard(byId.get(r.candidateId)!), reasons: r.reasons, match: matchMap.get(r.candidateId) ? { score: matchMap.get(r.candidateId)!.score, rank: matchMap.get(r.candidateId)!.rank, eligible: matchMap.get(r.candidateId)!.eligible, id: matchMap.get(r.candidateId)!.id } : null })),
    });
  })
);

// ---------- Comparison ----------
const compareInput = z.object({ candidateIds: z.array(z.string()).min(2, 'Select at least two candidates').max(6, 'Compare up to six candidates'), shortlistId: z.string().optional().nullable() });

async function comparisonData(me: string, body: z.infer<typeof compareInput>) {
  const db = await getDb();
  for (const cid of body.candidateIds) await assertCanView(cid, me);
  const bundles = await loadBundles({ ids: body.candidateIds, includeHidden: true });
  const matches = new Map<string, MatchResult>();
  let jobTitle: string | undefined;
  let requirements: any[] = [];
  if (body.shortlistId) {
    const s = await db.get(`SELECT * FROM shortlists WHERE id = $1 AND recruiter_id = $2`, [body.shortlistId, me]);
    if (!s) throw new HttpError(404, 'Shortlist not found');
    const snap = fromJson<any>(s.requirements_snapshot, {});
    jobTitle = snap.jobTitle;
    requirements = snap.requirements || [];
    const rows = await db.all(`SELECT * FROM match_results WHERE shortlist_id = $1`, [s.id]);
    for (const r of rows) {
      const m = parseMatchRow(r);
      matches.set(r.candidate_id, { candidateId: r.candidate_id, eligible: m.eligible, score: m.score, breakdown: m.breakdown, requirements: m.requirements, missingMandatory: m.requirements.filter((x) => x.priority === 'mandatory' && !x.satisfied && x.status !== 'review').map((x) => x.label), hiddenSkills: m.hiddenSkills, explanation: m.explanation });
    }
  }
  const order = new Map(body.candidateIds.map((cid, i) => [cid, i]));
  bundles.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const rows = buildComparison(bundles, matches);
  const reqMatrix = requirements.map((rq: any) => ({
    id: rq.id,
    label: rq.label,
    priority: rq.priority,
    category: rq.category,
    cells: bundles.map((c) => {
      const res = matches.get(c.id)?.requirements.find((x) => x.requirementId === rq.id);
      return { candidateId: c.id, status: res?.status || 'n/a', satisfied: !!res?.satisfied, strength: res?.strength ?? 0 };
    }),
  }));
  return { rows, jobTitle, reqMatrix, breakdowns: bundles.map((c) => ({ candidateId: c.id, breakdown: matches.get(c.id)?.breakdown || [] })) };
}

r.post(
  '/compare',
  ah(async (req, res) => {
    const body = compareInput.parse(req.body);
    const data = await comparisonData(uid(req), body);
    await logActivity(uid(req), 'compare', `Compared ${body.candidateIds.length} candidates${data.jobTitle ? ` for ${data.jobTitle}` : ''}`);
    res.json(data);
  })
);

r.post(
  '/compare/narrative',
  ah(async (req, res) => {
    const body = compareInput.parse(req.body);
    const data = await comparisonData(uid(req), body);
    try {
      res.json(await comparisonNarrative(data.rows, data.jobTitle));
    } catch (e: any) {
      throw new HttpError(502, `AI explanation failed: ${e.message}`);
    }
  })
);

export default r;
