/**
 * Evidence collection: finds traceable proof for a skill inside a candidate profile and
 * distinguishes explicit claims (Skills section) from demonstrated evidence
 * (projects, internships, certifications). External links are recorded but never
 * treated as verified — they are always labelled "not_verified".
 */
import { detectSkillsInText, findSkillMention, impliedBy, listContains, skillDef, relatedSkills, sentenceAround } from './taxonomy.js';
import type { CandidateBundle, Evidence, HiddenSkill } from './types.js';

const ACTION = /(built|build|developed|develop|implemented|deployed|deploy|containeri[sz]ed|trained|designed|integrated|created|automated|migrated|optimi[sz]ed|configured|wrote|hosted|set up|engineered|architected|fine[- ]tuned|analy[sz]ed|modelled|modeled|visuali[sz]ed|wrapped|orchestrated|managed)/i;

export const hasAction = (s: string) => ACTION.test(s);

export function claimedSkill(c: CandidateBundle, skill: string) {
  const target = (skillDef(skill)?.name || skill).toLowerCase();
  return c.skills.find((s) => (skillDef(s.name)?.name || s.name).toLowerCase() === target);
}

const firstLink = (...urls: (string | null | undefined)[]) => urls.find((u) => u && /^https?:\/\//i.test(u)) || null;

/**
 * All evidence for a skill: direct evidence first; if the skill is not directly demonstrated,
 * evidence for skills that imply it (e.g. TypeScript ⇒ JavaScript) is added at 85% strength.
 */
export function collectSkillEvidence(c: CandidateBundle, skill: string, requirementLabel = skill): Evidence[] {
  const direct = directEvidence(c, skill, requirementLabel);
  if (direct.some(isDemonstrated)) return direct;
  const target = skillDef(skill)?.name || skill;
  const implied: Evidence[] = [];
  for (const parent of impliedBy(target)) {
    for (const e of directEvidence(c, parent, requirementLabel)) {
      if (!isDemonstrated(e) && e.sourceType !== 'skill' && e.sourceType !== 'resume') continue;
      if (e.sourceType === 'skill' && direct.some((d) => d.sourceType === 'skill')) continue;
      implied.push({ ...e, skill: parent, strength: Math.round(e.strength * 0.85 * 100) / 100, inferred: true, excerpt: `Implied by ${parent}: ${e.excerpt}` });
    }
  }
  // keep the strongest implied item per source
  const best = new Map<string, Evidence>();
  for (const e of implied) {
    const k = `${e.sourceType}:${e.sourceId}`;
    if (!best.has(k) || best.get(k)!.strength < e.strength) best.set(k, e);
  }
  return [...direct, ...best.values()];
}

function directEvidence(c: CandidateBundle, skill: string, requirementLabel = skill): Evidence[] {
  const out: Evidence[] = [];
  const claim = claimedSkill(c, skill);
  const inferred = !claim;

  if (claim) {
    out.push({
      requirement: requirementLabel,
      skill,
      sourceType: 'skill',
      sourceId: claim.id,
      sourceTitle: 'Skills section',
      excerpt: `Listed "${claim.name}" — ${claim.proficiency}${claim.years ? `, ${claim.years} yr` : ''}`,
      evidenceType: 'Explicit Skill Claim',
      strength: 0.5,
      inferred: false,
      linkStatus: 'no_link',
    });
  }

  if (c.resumeText) {
    const mention = findSkillMention(c.resumeText, skill);
    if (mention) {
      out.push({
        requirement: requirementLabel,
        skill,
        sourceType: 'resume',
        sourceTitle: 'Uploaded resume',
        excerpt: mention.snippet,
        evidenceType: 'Resume Mention',
        strength: claim ? 0.5 : 0.45,
        inferred: !claim,
        linkStatus: 'no_link',
      });
    }
  }

  for (const p of c.projects) {
    const inList = listContains([...p.technologies, ...p.skillsDemonstrated], skill);
    const mention = findSkillMention(`${p.title}. ${p.description}`, skill);
    if (!inList && !mention) continue;
    const verb = mention ? hasAction(mention.snippet) : false;
    const strength = inList && mention ? 0.95 : inList ? 0.85 : verb ? 0.8 : 0.65;
    const link = firstLink(p.githubUrl, p.liveUrl, p.demoUrl);
    out.push({
      requirement: requirementLabel,
      skill,
      sourceType: 'project',
      sourceId: p.id,
      sourceTitle: p.title,
      excerpt: mention ? mention.snippet : `Technologies used: ${p.technologies.join(', ')}`,
      evidenceType: 'Project Demonstration',
      strength,
      inferred,
      linkUrl: link,
      linkStatus: link ? 'not_verified' : 'no_link',
    });
  }

  for (const i of c.internships) {
    const text = `${i.responsibilities || ''}\n${i.achievements || ''}`;
    const inList = listContains(i.technologies, skill);
    const mention = findSkillMention(text, skill);
    if (!inList && !mention) continue;
    const verb = mention ? hasAction(mention.snippet) : false;
    const strength = inList && mention ? 1 : inList || verb ? 0.9 : 0.75;
    const link = firstLink(...i.links);
    out.push({
      requirement: requirementLabel,
      skill,
      sourceType: 'internship',
      sourceId: i.id,
      sourceTitle: `${i.role} · ${i.organization}`,
      excerpt: mention ? mention.snippet : `Technologies used: ${i.technologies.join(', ')}`,
      evidenceType: i.kind === 'internship' ? 'Internship Experience' : 'Work Experience',
      strength,
      inferred,
      linkUrl: link,
      linkStatus: link ? 'not_verified' : 'no_link',
    });
  }

  for (const cert of c.certifications) {
    const mention = findSkillMention(`${cert.name} ${cert.issuer}`, skill);
    if (!mention) continue;
    out.push({
      requirement: requirementLabel,
      skill,
      sourceType: 'certification',
      sourceId: cert.id,
      sourceTitle: cert.name,
      excerpt: `${cert.name} — issued by ${cert.issuer}${cert.issueDate ? ` (${cert.issueDate})` : ''}`,
      evidenceType: 'Certification',
      strength: 0.8,
      inferred,
      linkUrl: cert.verificationUrl || null,
      linkStatus: cert.verificationUrl ? 'not_verified' : 'no_link',
    });
  }

  for (const e of c.education) {
    const mention = findSkillMention(`${e.coursework || ''} ${e.specialization || ''}`, skill);
    if (!mention) continue;
    out.push({
      requirement: requirementLabel,
      skill,
      sourceType: 'education',
      sourceId: e.id,
      sourceTitle: `${e.degree}${e.specialization ? ' — ' + e.specialization : ''}`,
      excerpt: `Coursework: ${mention.snippet}`,
      evidenceType: 'Coursework',
      strength: 0.4,
      inferred,
      linkStatus: 'no_link',
    });
  }
  return out;
}

export const isDemonstrated = (e: Evidence) => e.sourceType === 'project' || e.sourceType === 'internship' || e.sourceType === 'certification';

/** Related-technology evidence (e.g. Next.js for a React requirement). Never satisfies a requirement alone. */
export function relatedEvidence(c: CandidateBundle, skill: string, requirementLabel: string): Evidence[] {
  const out: Evidence[] = [];
  for (const r of relatedSkills(skill)) {
    const ev = collectSkillEvidence(c, r, requirementLabel).filter((e) => isDemonstrated(e) || e.sourceType === 'skill');
    if (ev.length) {
      const best = ev.sort((a, b) => b.strength - a.strength)[0];
      out.push({ ...best, skill: r, evidenceType: 'Related Technology', strength: 0.3, excerpt: `Related technology ${r}: ${best.excerpt}` });
    }
  }
  return out.slice(0, 2);
}

/**
 * Hidden skill detection: skills demonstrated in projects/internships that the candidate
 * did NOT list in their Skills section. Always labelled AI-inferred.
 */
export function detectHiddenSkills(c: CandidateBundle): HiddenSkill[] {
  const found = new Map<string, HiddenSkill>();
  const rank = { high: 3, medium: 2, low: 1 };
  const consider = (h: HiddenSkill) => {
    const prev = found.get(h.skill);
    if (!prev || rank[h.confidence] > rank[prev.confidence]) found.set(h.skill, h);
  };
  const label = 'AI-inferred · not confirmed by candidate';

  for (const p of c.projects) {
    const text = `${p.title}. ${p.description}`;
    const listSkills = new Set([...p.technologies, ...p.skillsDemonstrated].map((t) => skillDef(t)?.name).filter(Boolean) as string[]);
    const textHits = detectSkillsInText(text);
    const all = new Set([...listSkills, ...textHits.map((h) => h.skill)]);
    for (const skill of all) {
      const def = skillDef(skill);
      if (!def || def.category === 'Soft Skills' || claimedSkill(c, skill)) continue;
      const hit = textHits.find((h) => h.skill === skill);
      const snippet = hit ? sentenceAround(text, hit.index) : `Listed in project technologies: ${p.technologies.join(', ')}`;
      const verb = hit ? hasAction(snippet) : false;
      const confidence = listSkills.has(skill) && verb ? 'high' : listSkills.has(skill) || verb ? 'medium' : 'low';
      consider({
        skill,
        sourceType: 'project',
        sourceId: p.id,
        sourceTitle: p.title,
        excerpt: snippet,
        confidence,
        verificationStatus: label,
        linkUrl: firstLink(p.githubUrl, p.liveUrl, p.demoUrl),
      });
    }
  }
  for (const i of c.internships) {
    const text = `${i.responsibilities || ''}\n${i.achievements || ''}`;
    const listSkills = new Set(i.technologies.map((t) => skillDef(t)?.name).filter(Boolean) as string[]);
    const textHits = detectSkillsInText(text);
    const all = new Set([...listSkills, ...textHits.map((h) => h.skill)]);
    for (const skill of all) {
      const def = skillDef(skill);
      if (!def || def.category === 'Soft Skills' || claimedSkill(c, skill)) continue;
      const hit = textHits.find((h) => h.skill === skill);
      const snippet = hit ? sentenceAround(text, hit.index) : `Listed in internship technologies: ${i.technologies.join(', ')}`;
      const verb = hit ? hasAction(snippet) : false;
      const confidence = (listSkills.has(skill) && hit) || verb ? 'high' : listSkills.has(skill) ? 'medium' : 'low';
      consider({
        skill,
        sourceType: 'internship',
        sourceId: i.id,
        sourceTitle: `${i.role} · ${i.organization}`,
        excerpt: snippet,
        confidence,
        verificationStatus: label,
        linkUrl: firstLink(...i.links),
      });
    }
  }
  return [...found.values()].sort((a, b) => rank[b.confidence] - rank[a.confidence] || a.skill.localeCompare(b.skill));
}

// ---------- Experience helpers ----------
function toDate(s?: string | null): Date | null {
  if (!s) return null;
  const m = s.match(/^(\d{4})(?:-(\d{2}))?/);
  return m ? new Date(Number(m[1]), m[2] ? Number(m[2]) - 1 : 0, 1) : null;
}
export function monthsBetween(start?: string | null, end?: string | null): number {
  const a = toDate(start);
  if (!a) return 0;
  const b = toDate(end) || new Date();
  return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1);
}

export function experienceSummary(c: CandidateBundle) {
  let fullTimeMonths = 0;
  let internshipMonths = 0;
  let internshipCount = 0;
  for (const i of c.internships) {
    const m = monthsBetween(i.startDate, i.endDate);
    if (i.kind === 'internship') {
      internshipMonths += m;
      internshipCount++;
    } else if (i.kind === 'part-time' || i.kind === 'freelance') fullTimeMonths += m * 0.5;
    else fullTimeMonths += m;
  }
  // Internships count at half weight towards professional experience (transparent rule).
  const years = Math.round(((fullTimeMonths + internshipMonths * 0.5) / 12) * 10) / 10;
  return { fullTimeMonths, internshipMonths, internshipCount, years };
}
