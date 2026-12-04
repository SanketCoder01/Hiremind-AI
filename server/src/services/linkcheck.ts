/**
 * Runs the GitHub evidence check for one candidate and stores the results:
 *  - the profile GitHub link (compared with all of the candidate's listed skills)
 *  - each project's GitHub link, or its live/demo link when there is no GitHub link
 *    (compared with that project's technologies).
 */
import { getDb, toJson } from '../db/index.js';
import { checkLink, type LinkCheck } from '../lib/github.js';
import { loadBundles } from './candidates.js';

export interface CandidateLinkChecks {
  profile: LinkCheck | null;
  projects: Record<string, LinkCheck>;
}

export async function verifyCandidateLinks(candidateId: string): Promise<CandidateLinkChecks> {
  const [c] = await loadBundles({ ids: [candidateId], includeHidden: true });
  if (!c) return { profile: null, projects: {} };
  const db = await getDb();
  const out: CandidateLinkChecks = { profile: null, projects: {} };

  if (c.githubUrl) {
    out.profile = await checkLink(c.githubUrl, c.skills.map((s) => s.name));
    await db.run(`UPDATE candidate_profiles SET github_check = $1 WHERE user_id = $2`, [toJson(out.profile), candidateId]);
  }
  // Check projects one after another to stay well inside GitHub's rate limit.
  for (const p of c.projects.slice(0, 15)) {
    const url = p.githubUrl || p.liveUrl || p.demoUrl;
    if (!url) continue;
    const res = await checkLink(url, [...p.technologies, ...p.skillsDemonstrated]);
    out.projects[p.id] = res;
    await db.run(`UPDATE projects SET link_check = $1 WHERE id = $2`, [toJson(res), p.id]);
  }
  return out;
}
