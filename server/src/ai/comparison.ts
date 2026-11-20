/**
 * Candidate comparison & explanation. Strengths/limitations are derived strictly from
 * stored profile data and match results. An optional LLM narrative is grounded on the
 * same JSON and is clearly labelled. The recruiter makes the final decision.
 */
import { detectHiddenSkills, experienceSummary, isDemonstrated } from './evidence.js';
import { complete, llmAvailable, llmInfo } from './llm.js';
import type { CandidateBundle, MatchResult } from './types.js';

export interface ComparisonRow {
  candidateId: string;
  name: string;
  education: string;
  location: string;
  skills: string[];
  experienceYears: number;
  internships: number;
  projects: number;
  certifications: number;
  githubProjects: number;
  portfolio: boolean;
  score: number | null;
  mandatoryMet: string | null;
  preferredMet: string | null;
  missing: string[];
  evidenceQuality: { level: 'Strong' | 'Moderate' | 'Limited'; demonstrated: number; claimedOnly: number; inferred: number };
  strengths: string[];
  limitations: string[];
}

export function buildComparison(cands: CandidateBundle[], matches: Map<string, MatchResult>): ComparisonRow[] {
  return cands.map((c) => {
    const m = matches.get(c.id) || null;
    const x = experienceSummary(c);
    const hidden = detectHiddenSkills(c);
    const skillRes = m?.requirements.filter((r) => r.category === 'skill') || [];
    const demonstrated = skillRes.filter((r) => r.status === 'demonstrated').length;
    const claimedOnly = skillRes.filter((r) => r.status === 'claimed').length;
    const inferred = skillRes.filter((r) => r.status === 'demonstrated' && r.evidence.every((e) => e.inferred || !isDemonstrated(e)) && !r.evidence.some((e) => e.sourceType === 'skill')).length;
    const mand = m?.requirements.filter((r) => r.priority === 'mandatory' && r.status !== 'review') || [];
    const pref = m?.requirements.filter((r) => r.priority === 'preferred' && r.status !== 'review') || [];
    const gh = c.projects.filter((p) => p.githubUrl).length;
    const totalDemoSources = c.projects.length + c.internships.length + c.certifications.length;
    const ratio = skillRes.length ? demonstrated / skillRes.length : totalDemoSources > 4 ? 0.7 : 0.4;
    const level = ratio >= 0.7 ? 'Strong' : ratio >= 0.4 ? 'Moderate' : 'Limited';

    const strengths: string[] = [];
    const limitations: string[] = [];
    if (m?.eligible) strengths.push('Meets every mandatory JD requirement');
    if (demonstrated) strengths.push(`${demonstrated} JD skill${demonstrated === 1 ? '' : 's'} demonstrated with project/internship/certification evidence`);
    if (x.internshipCount >= 2) strengths.push(`${x.internshipCount} internships (${x.internshipMonths} months total)`);
    if (x.fullTimeMonths >= 12) strengths.push(`${Math.round(x.fullTimeMonths / 12)}+ yr full-time experience`);
    if (gh >= 2) strengths.push(`${gh} projects with GitHub repositories (not auto-verified)`);
    if (c.certifications.length >= 2) strengths.push(`${c.certifications.length} certifications`);
    if (hidden.filter((h) => h.confidence === 'high').length) strengths.push(`Inferred skills: ${hidden.filter((h) => h.confidence === 'high').slice(0, 3).map((h) => h.skill).join(', ')} (AI-inferred)`);

    if (m && m.missingMandatory.length) limitations.push(`Missing mandatory: ${m.missingMandatory.join(', ')}`);
    if (claimedOnly) limitations.push(`${claimedOnly} JD skill${claimedOnly === 1 ? ' is' : 's are'} claimed without supporting evidence`);
    const missingPref = pref.filter((p) => !p.satisfied).map((p) => p.label);
    if (missingPref.length) limitations.push(`Preferred gaps: ${missingPref.slice(0, 4).join(', ')}`);
    if (x.internshipCount === 0 && x.fullTimeMonths === 0) limitations.push('No internship or work experience listed');
    if (gh === 0) limitations.push('No GitHub repositories linked');
    if (!c.portfolioUrl) limitations.push('No portfolio link');

    const top = c.education.slice().sort((a, b) => (b.graduationYear || 0) - (a.graduationYear || 0))[0];
    return {
      candidateId: c.id,
      name: c.fullName,
      education: top ? `${top.degree}${top.specialization ? ' — ' + top.specialization : ''}, ${top.institution}${top.score ? ` (${top.score})` : ''}` : '—',
      location: [c.city, c.state].filter(Boolean).join(', ') || '—',
      skills: c.skills.map((s) => s.name),
      experienceYears: x.years,
      internships: x.internshipCount,
      projects: c.projects.length,
      certifications: c.certifications.length,
      githubProjects: gh,
      portfolio: !!c.portfolioUrl,
      score: m ? m.score : null,
      mandatoryMet: m ? `${mand.filter((r) => r.satisfied).length}/${mand.length}` : null,
      preferredMet: m ? `${pref.filter((r) => r.satisfied).length}/${pref.length}` : null,
      missing: m ? m.requirements.filter((r) => !r.satisfied && r.status !== 'review').map((r) => r.label) : [],
      evidenceQuality: { level, demonstrated, claimedOnly, inferred },
      strengths,
      limitations,
    };
  });
}

export async function comparisonNarrative(rows: ComparisonRow[], jobTitle?: string) {
  if (!llmAvailable()) {
    const sorted = rows.slice().sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const lines = sorted.map(
      (r) =>
        `• ${r.name}: ${r.strengths.slice(0, 2).join('; ') || 'limited documented strengths'}. ${r.limitations.length ? 'Watch-outs: ' + r.limitations.slice(0, 2).join('; ') + '.' : ''}`
    );
    return {
      engine: 'rules' as const,
      model: null,
      text: `Rule-based summary${jobTitle ? ` for ${jobTitle}` : ''} (no LLM configured — generated from stored evidence only):\n${lines.join('\n')}\nThis summary assists your review; the hiring decision remains yours.`,
    };
  }
  const info = llmInfo();
  const text = await complete(
    'You assist a recruiter comparing candidates. Use ONLY the JSON data provided. Do not invent facts, links or qualifications. For each candidate give 2-3 sentences on strengths and limitations, referencing evidence. End by reminding that the recruiter makes the final decision. Do not rank by or mention gender, age, religion, caste or other protected characteristics.',
    `Role: ${jobTitle || 'n/a'}\nCandidates JSON:\n${JSON.stringify(rows, null, 1).slice(0, 20000)}`,
    { maxTokens: 1200 }
  );
  return { engine: 'llm' as const, model: `${info.provider}:${info.model}`, text };
}
