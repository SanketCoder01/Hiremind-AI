import { getDb, id, now, toJson, fromJson } from '../db/index.js';
import { matchCandidates } from '../ai/matchingEngine.js';
import type { JDAnalysis, MatchResult } from '../ai/types.js';
import { getCandidatePool, candidatePoolVersion } from './candidates.js';
import { matchInBackground } from './matchPool.js';
import { logActivity } from './notify.js';
import { HttpError } from '../lib/http.js';

export async function getAnalysis(jdId: string) {
  const db = await getDb();
  const row = await db.get(`SELECT * FROM jd_analyses WHERE jd_id = $1`, [jdId]);
  if (!row) return null;
  return {
    data: fromJson<JDAnalysis>(row.data, null as any),
    engine: row.engine as 'llm' | 'rules',
    model: row.model as string | null,
    warnings: fromJson<string[]>(row.warnings, []),
    edited: !!row.edited,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Matching scans the whole candidate pool and is CPU-heavy. Only a few runs execute at the
// same time; the rest wait their turn, so one busy minute cannot freeze the API for everyone.
const MAX_PARALLEL = Math.max(1, Number(process.env.MATCH_CONCURRENCY || 2));
let running = 0;
const queue: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) {
    if (queue.length > 200) throw new HttpError(503, 'The server is busy matching other JDs. Try again in a minute.');
    await new Promise<void>((resolve) => queue.push(resolve));
  }
  running++;
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

export function runMatching(jdId: string, recruiterId: string, limit = 20) {
  return withSlot(() => runMatchingNow(jdId, recruiterId, limit));
}

async function runMatchingNow(jdId: string, recruiterId: string, limit = 20) {
  const db = await getDb();
  const jd = await db.get(`SELECT * FROM jds WHERE id = $1 AND recruiter_id = $2`, [jdId, recruiterId]);
  if (!jd) throw new HttpError(404, 'Job description not found');
  const analysis = await getAnalysis(jdId);
  if (!analysis) throw new HttpError(400, 'Analyze the JD before running matching');
  if (!analysis.data.requirements.length) throw new HttpError(400, 'Add at least one requirement before matching');

  const version = candidatePoolVersion();
  const candidates = await getCandidatePool();
  const run = await matchInBackground(analysis.data, jd.raw_text, candidates, version, limit);
  const shortlistId = id();
  const ts = now();
  const count = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM shortlists WHERE jd_id = $1`, [jdId]);
  const name = `${analysis.data.jobTitle} — Run ${Number(count?.n || 0) + 1}`;

  await db.tx(async (t) => {
    await t.run(
      `INSERT INTO shortlists (id, jd_id, recruiter_id, name, engine, total_screened, eligible_count, requirements_snapshot, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [shortlistId, jdId, recruiterId, name, `matching:evidence-v1 · extraction:${analysis.engine}`, run.totalScreened, run.eligibleCount, toJson(analysis.data), ts]
    );
    const save = async (m: MatchResult, rank: number | null) => {
      const mid = id();
      await t.run(
        `INSERT INTO match_results (id, shortlist_id, candidate_id, rank, score, eligible, breakdown, requirement_results, hidden_skills, explanation, status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'matched',$11,$11)`,
        [mid, shortlistId, m.candidateId, rank, m.score, m.eligible ? 1 : 0, toJson(m.breakdown), toJson(m.requirements), toJson(m.hiddenSkills), m.explanation, ts]
      );
      for (const r of m.requirements)
        for (const e of r.evidence) {
          await t.run(
            `INSERT INTO evidence_records (id, match_result_id, candidate_id, requirement, skill, source_type, source_id, source_title, excerpt, evidence_type, strength, inferred, link_url, link_status)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
            [id(), mid, m.candidateId, r.label, e.skill || null, e.sourceType, e.sourceId || null, e.sourceTitle, e.excerpt, e.evidenceType, e.strength, e.inferred ? 1 : 0, e.linkUrl || null, e.linkStatus || 'no_link']
          );
        }
    };
    let rank = 1;
    for (const m of run.ranked) await save(m, rank++);
    for (const m of run.nearMisses) await save(m, null);
    await t.run(`UPDATE jds SET status = 'matched', updated_at = $1 WHERE id = $2`, [ts, jdId]);
  });

  await logActivity(recruiterId, 'shortlist_generated', `Generated shortlist "${name}" — ${run.ranked.length} eligible candidate(s) from ${run.totalScreened} screened`, { shortlistId, jdId });

  // Discovery activity for candidates who allow it (no recruiter-private data included).
  const ids = run.ranked.map((m) => m.candidateId);
  if (ids.length) {
    const allowed = await db.all<{ user_id: string }>(
      `SELECT user_id FROM candidate_profiles WHERE notify_on_discovery = 1 AND user_id IN (${ids.map((_, i) => `$${i + 1}`).join(',')})`,
      ids
    );
    for (const a of allowed) await logActivity(a.user_id, 'discovered', `Your profile appeared in a recruiter's AI shortlist for "${analysis.data.jobTitle}"`, { jdTitle: analysis.data.jobTitle });
  }
  return { shortlistId, ...summarize(run) };
}

const summarize = (run: ReturnType<typeof matchCandidates>) => ({ totalScreened: run.totalScreened, eligibleCount: run.eligibleCount, returned: run.ranked.length });

export function parseMatchRow(r: any) {
  return {
    id: r.id,
    shortlistId: r.shortlist_id,
    candidateId: r.candidate_id,
    rank: r.rank,
    score: Number(r.score),
    eligible: !!r.eligible,
    breakdown: fromJson(r.breakdown, []),
    requirements: fromJson<MatchResult['requirements']>(r.requirement_results, []),
    hiddenSkills: fromJson<MatchResult['hiddenSkills']>(r.hidden_skills, []),
    explanation: r.explanation,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
