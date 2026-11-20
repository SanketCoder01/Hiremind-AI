import { getDb, fromJson } from '../db/index.js';
import type { CandidateBundle } from '../ai/types.js';
import { regionOf } from '../ai/taxonomy.js';

const inList = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => `$${i + 1 + offset}`).join(',');

/**
 * Load full candidate bundles (profile + education + skills + projects + internships +
 * certifications + preferences). Protected characteristics are intentionally NOT selected.
 */
export async function loadBundles(opts: { ids?: string[]; includeHidden?: boolean } = {}): Promise<CandidateBundle[]> {
  const db = await getDb();
  const where: string[] = [`u.role = 'candidate'`];
  const params: unknown[] = [];
  if (!opts.includeHidden) where.push(`COALESCE(p.visibility,'visible') = 'visible'`);
  if (opts.ids) {
    if (!opts.ids.length) return [];
    where.push(`u.id IN (${inList(opts.ids.length)})`);
    params.push(...opts.ids);
  }
  const users = await db.all(
    `SELECT u.id, u.full_name, u.email, p.headline, p.summary, p.city, p.state, p.country, p.employment_status,
            p.avatar_path, p.github_url, p.linkedin_url, p.portfolio_url, p.resume_text, p.resume_name
       FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id
      WHERE ${where.join(' AND ')}
      ORDER BY u.full_name`,
    params
  );
  if (!users.length) return [];
  const ids = users.map((u) => u.id);
  const ph = inList(ids.length);
  const [skills, edu, projects, interns, certs, prefs] = await Promise.all([
    db.all(`SELECT * FROM skills WHERE user_id IN (${ph}) ORDER BY created_at`, ids),
    db.all(`SELECT * FROM education WHERE user_id IN (${ph}) ORDER BY graduation_year DESC`, ids),
    db.all(`SELECT * FROM projects WHERE user_id IN (${ph}) ORDER BY start_date DESC`, ids),
    db.all(`SELECT * FROM internships WHERE user_id IN (${ph}) ORDER BY start_date DESC`, ids),
    db.all(`SELECT * FROM certifications WHERE user_id IN (${ph}) ORDER BY issue_date DESC`, ids),
    db.all(`SELECT * FROM candidate_preferences WHERE user_id IN (${ph})`, ids),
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
      resumeText: u.resume_text || null,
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
      skills: (gs.get(u.id) || []).map((s: any) => ({ id: s.id, name: s.name, category: s.category, proficiency: s.proficiency, years: Number(s.years || 0) })),
      education: (ge.get(u.id) || []).map((e: any) => ({
        id: e.id, degree: e.degree, specialization: e.specialization, institution: e.institution, university: e.university,
        startYear: e.start_year, graduationYear: e.graduation_year, score: e.score, coursework: e.coursework,
      })),
      projects: (gp.get(u.id) || []).map((p: any) => ({
        id: p.id, title: p.title, description: p.description, technologies: fromJson(p.technologies, []), skillsDemonstrated: fromJson(p.skills_demonstrated, []),
        startDate: p.start_date, endDate: p.end_date, githubUrl: p.github_url, liveUrl: p.live_url, demoUrl: p.demo_url,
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
