/**
 * Placement status.
 * A candidate counts as "placed" once any company marks them as Selected. Other recruiters
 * still see the candidate, with a "Placed at <company>" badge. The candidate decides whether
 * they are still open to more offers; recruiters can always try to make an offer, but the UI
 * asks them to confirm when the candidate has said they are not looking.
 */
import { getDb, fromJson } from '../db/index.js';

export interface Placement {
  company: string;
  jobTitle: string | null;
  at: string;
  byYou: boolean;
}

export interface PlacementInfo {
  placed: boolean;
  openToOffers: boolean;
  placements: Placement[];
}

const inList = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => `$${i + 1 + offset}`).join(',');

/** Placement info for many candidates at once. `viewer` marks placements made by this recruiter. */
export async function getPlacements(candidateIds: string[], viewer?: string): Promise<Map<string, PlacementInfo>> {
  const out = new Map<string, PlacementInfo>();
  const ids = [...new Set(candidateIds)];
  if (!ids.length) return out;
  const db = await getDb();
  const rows: any[] = [];
  const prefs: any[] = [];
  // Chunked so a very long list never exceeds the database's bind-parameter limit.
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    const ph = inList(chunk.length);
    const [r, p] = await Promise.all([
      db.all(
        `SELECT mr.candidate_id, mr.updated_at, mr.created_at, s.recruiter_id, s.requirements_snapshot, rp.company, u.full_name AS recruiter_name
           FROM match_results mr
           JOIN shortlists s ON s.id = mr.shortlist_id
           LEFT JOIN recruiter_profiles rp ON rp.user_id = s.recruiter_id
           LEFT JOIN users u ON u.id = s.recruiter_id
          WHERE mr.status = 'selected' AND mr.candidate_id IN (${ph})
          ORDER BY COALESCE(mr.updated_at, mr.created_at) DESC`,
        chunk
      ),
      db.all(`SELECT user_id, open_to_offers FROM candidate_profiles WHERE user_id IN (${ph})`, chunk),
    ]);
    rows.push(...r);
    prefs.push(...p);
  }
  const open = new Map(prefs.map((p) => [p.user_id, p.open_to_offers === null || p.open_to_offers === undefined ? true : Number(p.open_to_offers) === 1]));
  for (const id of ids) out.set(id, { placed: false, openToOffers: open.get(id) ?? true, placements: [] });
  for (const r of rows) {
    const info = out.get(r.candidate_id)!;
    const company = r.company || r.recruiter_name || 'A company';
    if (info.placements.some((p) => p.company === company)) continue;
    info.placements.push({
      company,
      jobTitle: fromJson<any>(r.requirements_snapshot, {}).jobTitle || null,
      at: r.updated_at || r.created_at,
      byYou: !!viewer && r.recruiter_id === viewer,
    });
    info.placed = true;
  }
  return out;
}

/** Placement counts for all visible candidates (one aggregate query). */
export async function placementCounts(): Promise<{ total: number; placedOpen: number; placedClosed: number }> {
  const db = await getDb();
  const [tot, rows] = await Promise.all([
    db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE u.role = 'candidate' AND COALESCE(p.visibility,'visible') = 'visible'`),
    db.all(
      `SELECT COALESCE(p.open_to_offers, 1) AS o, COUNT(*) AS n
         FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id
        WHERE u.role = 'candidate' AND COALESCE(p.visibility,'visible') = 'visible'
          AND EXISTS (SELECT 1 FROM match_results mr WHERE mr.candidate_id = u.id AND mr.status = 'selected')
        GROUP BY COALESCE(p.open_to_offers, 1)`
    ),
  ]);
  let placedOpen = 0, placedClosed = 0;
  for (const r of rows as any[]) Number(r.o) === 1 ? (placedOpen += Number(r.n)) : (placedClosed += Number(r.n));
  return { total: Number(tot?.n || 0), placedOpen, placedClosed };
}

export async function getPlacement(candidateId: string, viewer?: string): Promise<PlacementInfo> {
  return (await getPlacements([candidateId], viewer)).get(candidateId) || { placed: false, openToOffers: true, placements: [] };
}
