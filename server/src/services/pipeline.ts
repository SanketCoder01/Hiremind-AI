import { getDb, id, now } from '../db/index.js';
import { HttpError } from '../lib/http.js';
import { STATUS_FLOW, STATUS_LABEL, logActivity, notify, statusMessage, type PipelineStatus } from './notify.js';
import { fromJson } from '../db/index.js';
import { pushToRecruiters } from '../lib/supabase.js';

export async function getOwnedMatch(matchId: string, recruiterId: string) {
  const db = await getDb();
  const row = await db.get(
    `SELECT mr.*, s.recruiter_id, s.jd_id, s.requirements_snapshot, u.full_name AS candidate_name
       FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id JOIN users u ON u.id = mr.candidate_id
      WHERE mr.id = $1`,
    [matchId]
  );
  if (!row || row.recruiter_id !== recruiterId) throw new HttpError(404, 'Shortlist entry not found');
  return row;
}

export function canTransition(from: PipelineStatus, to: PipelineStatus): boolean {
  if (from === to) return false;
  if (from === 'selected') return false;
  if (from === 'rejected') return to === 'shortlisted';
  if (to === 'rejected') return true;
  return STATUS_FLOW.indexOf(to) > STATUS_FLOW.indexOf(from);
}

export async function changeStatus(matchId: string, recruiterId: string, to: PipelineStatus, note?: string, extra?: string) {
  const db = await getDb();
  const row = await getOwnedMatch(matchId, recruiterId);
  const from = row.status as PipelineStatus;
  if (!STATUS_FLOW.includes(to)) throw new HttpError(400, 'Unknown status');
  if (!canTransition(from, to)) throw new HttpError(409, `Cannot move from ${STATUS_LABEL[from]} to ${STATUS_LABEL[to]}`);
  if (!row.eligible && to !== 'rejected') {
    // Near-miss candidates can be reviewed but the UI warns; allow explicit recruiter override.
  }
  const ts = now();
  await db.run(`UPDATE match_results SET status = $1, updated_at = $2 WHERE id = $3`, [to, ts, matchId]);
  await db.run(
    `INSERT INTO status_history (id, match_result_id, candidate_id, recruiter_id, from_status, to_status, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id(), matchId, row.candidate_id, recruiterId, from, to, note || null, ts]
  );
  const snap = fromJson<{ jobTitle?: string }>(row.requirements_snapshot, {});
  const rp = await db.get(`SELECT company FROM recruiter_profiles WHERE user_id = $1`, [recruiterId]);
  const jobTitle = snap.jobTitle || 'the role';
  const msg = statusMessage(to, { jobTitle, company: rp?.company, extra });
  if (to !== 'matched') {
    await notify(row.candidate_id, msg.type, msg.title, msg.body, { matchId, status: to, jobTitle, company: rp?.company || null });
    await logActivity(row.candidate_id, 'status_update', `${msg.title} — ${jobTitle}`, { status: to });
  }
  await logActivity(recruiterId, 'status_change', `${row.candidate_name}: ${STATUS_LABEL[from]} → ${STATUS_LABEL[to]} (${jobTitle})`, { matchId, from, to });
  // Placement changes are visible to every recruiter ("Placed at ...") and to the admin panel.
  if (to === 'selected' || from === 'selected') await pushToRecruiters('candidates_changed', { reason: 'placement' });
  return { from, to };
}
