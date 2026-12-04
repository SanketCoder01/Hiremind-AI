import { getDb, fromJson } from '../db/index.js';
import type { CandidateBundle } from '../ai/types.js';
import { regionOf } from '../ai/taxonomy.js';
import { onCandidatesChanged } from '../lib/supabase.js';

const inList = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => `$${i + 1 + offset}`).join(',');

/**
 * Load full candidate bundles (profile + education + skills + projects + internships +
 * certifications + preferences). Protected characteristics are intentionally NOT selected.
 */
const CHUNK = 1000; // stay far below Postgres' 65,535 bind-parameter limit

async function inChunks<T>(ids: string[], run: (ph: string, chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    out.push(...(await run(inList(chunk.length), chunk)));
  }
  return out;
}

export async function loadBundles(opts: { ids?: string[]; includeHidden?: boolean } = {}): Promise<CandidateBundle[]> {
  const db = await getDb();
  const where: string[] = [`u.role = 'candidate'`];
  if (!opts.includeHidden) where.push(`COALESCE(p.visibility,'visible') = 'visible'`);
  const cols = `u.id, u.full_name, u.email, p.headline, p.summary, p.city, p.state, p.country, p.employment_status,
            p.avatar_path, p.github_url, p.linkedin_url, p.portfolio_url, p.resume_text, p.resume_name, p.github_check`;
  let users: any[];
  let child: (table: string, order: string) => Promise<any[]>;
  if (opts.ids) {
    if (!opts.ids.length) return [];
    const ids = [...new Set(opts.ids)];
    users = await inChunks(ids, (ph, chunk) => db.all(`SELECT ${cols} FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE ${where.join(' AND ')} AND u.id IN (${ph})`, chunk));
    users.sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
    const found = users.map((u) => u.id);
    child = (table, order) => inChunks(found, (ph, chunk) => db.all(`SELECT * FROM ${table} WHERE user_id IN (${ph}) ORDER BY ${order}`, chunk));
  } else {
    // Whole candidate pool: filter child tables with a sub-query instead of a giant ID list.
    users = await db.all(`SELECT ${cols} FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE ${where.join(' AND ')} ORDER BY u.full_name`);
    const sub = `SELECT u.id FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE ${where.join(' AND ')}`;
    child = (table, order) => db.all(`SELECT * FROM ${table} WHERE user_id IN (${sub}) ORDER BY ${order}`);
  }
  if (!users.length) return [];
  const [skills, edu, projects, interns, certs, prefs] = await Promise.all([
    child('skills', 'created_at'),
    child('education', 'graduation_year DESC'),
    child('projects', 'start_date DESC'),
    child('internships', 'start_date DESC'),
    child('certifications', 'issue_date DESC'),
    child('candidate_preferences', 'user_id'),
  ]);
  const group = <T extends { user_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) (m.get(r.user_id) || m.set(r.user_id, []).get(r.user_id)!).push(r);
    return m;
  };
  const gs = group(skills as any[]), ge = group(edu as any[]), gp = group(projects as any[]), gi = group(interns as any[]), gc = group(certs as any[]);
  const pm = new Map((prefs as any[]).map((p) => [p.user_id, p]));

  return users.map((u) => {
    const pr = pm.get(u.id);
    return {
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      // Very long resumes are trimmed in memory; the full file stays downloadable.
      resumeText: u.resume_text ? String(u.resume_text).slice(0, 30000) : null,
      resumeName: u.resume_name || null,
      headline: u.headline,
      summary: u.summary,
      city: u.city,
      state: u.state,
      country: u.country,
      employmentStatus: u.employment_status,
      avatarPath: u.avatar_path,
      githubUrl: u.github_url,
      linkedinUrl: u.linkedin_url,
      portfolioUrl: u.portfolio_url,
      githubCheck: fromJson(u.github_check, null),
      skills: (gs.get(u.id) || []).map((s: any) => ({ id: s.id, name: s.name, category: s.category, proficiency: s.proficiency, years: Number(s.years || 0) })),
      education: (ge.get(u.id) || []).map((e: any) => ({
        id: e.id, degree: e.degree, specialization: e.specialization, institution: e.institution, university: e.university,
        startYear: e.start_year, graduationYear: e.graduation_year, score: e.score, coursework: e.coursework,
      })),
      projects: (gp.get(u.id) || []).map((p: any) => ({
        id: p.id, title: p.title, description: p.description, technologies: fromJson(p.technologies, []), skillsDemonstrated: fromJson(p.skills_demonstrated, []),
        startDate: p.start_date, endDate: p.end_date, githubUrl: p.github_url, liveUrl: p.live_url, demoUrl: p.demo_url, linkCheck: fromJson(p.link_check, null),
      })),
      internships: (gi.get(u.id) || []).map((i: any) => ({
        id: i.id, organization: i.organization, role: i.role, kind: i.kind, startDate: i.start_date, endDate: i.end_date,
        responsibilities: i.responsibilities, technologies: fromJson(i.technologies, []), achievements: i.achievements, links: fromJson(i.links, []),
      })),
      certifications: (gc.get(u.id) || []).map((c: any) => ({
        id: c.id, name: c.name, issuer: c.issuer, issueDate: c.issue_date, credentialId: c.credential_id, verificationUrl: c.verification_url,
      })),
      preferences: {
        preferredStates: fromJson(pr?.preferred_states, []),
        preferredCities: fromJson(pr?.preferred_cities, []),
        workModes: fromJson(pr?.work_modes, []),
        jobTypes: fromJson(pr?.job_types, []),
        openToRelocate: !!pr?.open_to_relocate,
      },
    } as CandidateBundle & { resumeName: string | null };
  });
}

export function profileCompletion(c: CandidateBundle & { phone?: string | null; resumeName?: string | null }) {
  const checks: [string, boolean][] = [
    ['Basic details', !!(c.fullName && c.city && c.state)],
    ['Professional summary', !!(c.summary && c.summary.length > 30)],
    ['Education', c.education.length > 0],
    ['At least 3 skills', c.skills.length >= 3],
    ['At least one project', c.projects.length > 0],
    ['Internship / experience', c.internships.length > 0],
    ['Certification', c.certifications.length > 0],
    ['GitHub or portfolio link', !!(c.githubUrl || c.portfolioUrl || c.linkedinUrl)],
    ['Work preferences', c.preferences.workModes.length > 0 || c.preferences.preferredStates.length > 0],
    ['Resume uploaded', !!c.resumeName],
  ];
  const done = checks.filter((x) => x[1]).length;
  return { percent: Math.round((done / checks.length) * 100), checks: checks.map(([label, ok]) => ({ label, ok })) };
}

/** Card-level summary for lists (no private contact details). */
export function candidateCard(c: CandidateBundle) {
  const top = c.education[0];
  return {
    id: c.id,
    fullName: c.fullName,
    headline: c.headline,
    city: c.city,
    state: c.state,
    region: regionOf(c.state),
    avatarPath: c.avatarPath,
    education: top ? `${top.degree}${top.specialization ? ' — ' + top.specialization : ''}` : null,
    institution: top?.institution || null,
    graduationYear: top?.graduationYear || null,
    skills: c.skills.map((s) => s.name),
    hasResume: !!c.resumeText,
    projects: c.projects.length,
    internships: c.internships.filter((i) => i.kind === 'internship').length,
    experience: c.internships.length,
    certifications: c.certifications.length,
    workModes: c.preferences.workModes,
    preferredLocations: [...c.preferences.preferredCities, ...c.preferences.preferredStates],
  };
}

// ---------------------------------------------------------------------------------------------
// Shared candidate pool cache
// Recruiter dashboards, search, matching and the assistant all need the full visible candidate
// pool. Instead of every request reloading every candidate from the database, the pool is loaded
// once and shared. It refreshes after any candidate change (immediately on this server) and at
// most every POOL_TTL_MS otherwise. Concurrent requests share one load ("single flight").
// Callers must treat the returned objects as read-only.
// ---------------------------------------------------------------------------------------------
const POOL_TTL_MS = Number(process.env.CANDIDATE_CACHE_SECONDS || 60) * 1000;
let pool: { at: number; version: number; data: CandidateBundle[] } | null = null;
let loading: Promise<CandidateBundle[]> | null = null;
let version = 0;

export function invalidateCandidatePool() {
  version++;
}

// Any candidate change (profile edit, sign-up, placement, deletion) refreshes the cache.
onCandidatesChanged(invalidateCandidatePool);

export function candidatePoolVersion() {
  return version;
}

export async function getCandidatePool(): Promise<CandidateBundle[]> {
  if (pool && pool.version === version && Date.now() - pool.at < POOL_TTL_MS) return pool.data;
  if (loading) return loading;
  const v = version;
  loading = loadBundles()
    .then((data) => {
      pool = { at: Date.now(), version: v, data };
      return data;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}
