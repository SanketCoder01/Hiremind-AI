/**
 * Natural-language recruiter assistant.
 * 1. Interpret the query into a structured, displayable filter object (rules or LLM).
 * 2. Apply the filters to the REAL candidate database only — answers are never generated
 *    from model knowledge, so results cannot be fabricated.
 */
import { collectSkillEvidence, experienceSummary, isDemonstrated } from './evidence.js';
import { complete, llmAvailable, llmInfo, parseJsonLoose } from './llm.js';
import { CITY_STATE, INDIAN_STATES, STATE_REGION, canonicalSkill, degreeLevel, detectSkillsInText, regionOf, EDU_LEVELS, type EduLevel } from './taxonomy.js';
import type { CandidateBundle } from './types.js';

export interface AssistantFilters {
  intent: 'search' | 'compare' | 'mandatory_check';
  skills: string[];
  skillMode: 'all' | 'any';
  requireEvidence: boolean;
  evidenceSource: 'any' | 'project' | 'internship';
  states: string[];
  cities: string[];
  regions: string[];
  minInternships?: number;
  minProjects?: number;
  minYears?: number;
  hasCertification?: boolean;
  certKeywords: string[];
  minEducation?: EduLevel;
  githubEvidence?: boolean;
  workModes: string[];
  compareTop?: number;
}

const NUMS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const toNum = (s: string) => NUMS[s.toLowerCase()] ?? Number(s);

export function parseQueryRules(q: string): AssistantFilters {
  const t = q.toLowerCase();
  const f: AssistantFilters = {
    intent: 'search',
    skills: [],
    skillMode: 'all',
    requireEvidence: false,
    evidenceSource: 'any',
    states: [],
    cities: [],
    regions: [],
    certKeywords: [],
    workModes: [],
  };
  f.skills = detectSkillsInText(q)
    .map((h) => h.skill)
    .filter((s) => !(s === 'Git' && /github/i.test(q) && !/\bgit\b/i.test(q)));
  if (/\b(either|any of|or)\b/.test(t) && !/\b(both|and)\b/.test(t)) f.skillMode = 'any';
  if (/(practical|hands[- ]on|demonstrat|proven|real[- ]world|evidence|worked with|used)/.test(t)) f.requireEvidence = true;
  if (/(in (their|the) projects?|project evidence|projects? (using|with))/.test(t)) {
    f.requireEvidence = true;
    f.evidenceSource = 'project';
  }
  if (/(internship evidence|during (an |their )?internships?|in (their )?internships?)/.test(t) && !/at least|minimum|\d\+? internships?/.test(t)) {
    f.requireEvidence = true;
    f.evidenceSource = 'internship';
  }
  for (const s of INDIAN_STATES) if (new RegExp(`\\b${s.toLowerCase()}\\b`).test(t)) f.states.push(s);
  for (const c of Object.keys(CITY_STATE)) if (new RegExp(`\\b${c.toLowerCase()}\\b`).test(t) && !f.states.includes(c)) f.cities.push(c);
  const regionWords: Record<string, string> = { 'south india': 'South', southern: 'South', 'north india': 'North', northern: 'North', 'west india': 'West', western: 'West', 'east india': 'East', eastern: 'East', 'north-east': 'North-East', northeast: 'North-East', central: 'Central' };
  for (const [w, r] of Object.entries(regionWords)) if (t.includes(w) && !f.regions.includes(r)) f.regions.push(r);

  const intern = t.match(/(?:at least|minimum|min\.?|more than|over)?\s*(\d+|one|two|three|four|five)\+?\s*(?:or more\s*)?internships?/);
  if (intern) f.minInternships = toNum(intern[1]) + (/(more than|over)/.test(t) ? 1 : 0);
  else if (/with (an )?internships?|internship experience|has (done )?(an )?internship/.test(t)) f.minInternships = 1;
  const proj = t.match(/(?:at least|minimum)?\s*(\d+|one|two|three|four|five)\+?\s*projects?/);
  if (proj) f.minProjects = toNum(proj[1]);
  const yrs = t.match(/(\d+(?:\.\d+)?)\+?\s*years?/);
  if (yrs) f.minYears = Number(yrs[1]);
  if (/certif/.test(t)) {
    f.hasCertification = true;
    f.certKeywords = f.skills.filter((s) => new RegExp(`${s.toLowerCase()}[^.]{0,20}certif|certif[^.]{0,30}${s.toLowerCase()}`).test(t));
  }
  if (/github/.test(t)) f.githubEvidence = true;
  if (/(m\.?tech|master|mca|m\.?sc|postgraduate)/.test(t)) f.minEducation = 'master';
  else if (/(b\.?tech|b\.?e\b|bachelor|graduate|bca|b\.?sc)/.test(t)) f.minEducation = 'bachelor';
  if (/\bremote\b/.test(t)) f.workModes.push('remote');
  if (/\bhybrid\b/.test(t)) f.workModes.push('hybrid');
  if (/on[- ]?site|in[- ]office/.test(t)) f.workModes.push('onsite');

  const cmp = t.match(/compare\s+(?:the\s+)?(?:top\s+)?(\d+|two|three|four|five|six|seven|eight|nine|ten)?/);
  if (cmp) {
    f.intent = 'compare';
    f.compareTop = cmp[1] ? toNum(cmp[1]) : 5;
  }
  if (/(satisf|meet|fulfil|fulfill)\w*\s+(every|all)\s+(the\s+)?mandatory/.test(t) || /all mandatory (jd )?requirements/.test(t)) f.intent = 'mandatory_check';
  return f;
}

const LLM_SYSTEM = `Convert a recruiter's natural-language candidate search into JSON filters. Use ONLY these keys:
intent ("search"|"compare"|"mandatory_check"), skills (string[] of technologies), skillMode ("all"|"any"), requireEvidence (boolean: true when practical/demonstrated/hands-on experience is asked), evidenceSource ("any"|"project"|"internship"), states (Indian state names), cities, regions ("North"|"South"|"East"|"West"|"Central"|"North-East"), minInternships, minProjects, minYears, hasCertification, certKeywords, minEducation ("diploma"|"bachelor"|"master"|"phd"), githubEvidence (boolean), workModes (subset of remote|hybrid|onsite), compareTop (number).
Omit keys that the query does not mention. Respond with ONLY the JSON object.`;

export async function interpretQuery(q: string): Promise<{ filters: AssistantFilters; engine: 'llm' | 'rules'; model: string | null; warning?: string }> {
  const rules = parseQueryRules(q);
  if (!llmAvailable()) return { filters: rules, engine: 'rules', model: null };
  try {
    const raw: any = parseJsonLoose(await complete(LLM_SYSTEM, q, { json: true, maxTokens: 600 }));
    const arr = (v: any) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
    const n = (v: any) => (typeof v === 'number' && v >= 0 ? v : undefined);
    const filters: AssistantFilters = {
      intent: ['search', 'compare', 'mandatory_check'].includes(raw.intent) ? raw.intent : rules.intent,
      skills: arr(raw.skills).map(canonicalSkill),
      skillMode: raw.skillMode === 'any' ? 'any' : 'all',
      requireEvidence: !!raw.requireEvidence,
      evidenceSource: ['project', 'internship'].includes(raw.evidenceSource) ? raw.evidenceSource : 'any',
      states: arr(raw.states).filter((s) => STATE_REGION[s]),
      cities: arr(raw.cities),
      regions: arr(raw.regions),
      minInternships: n(raw.minInternships),
      minProjects: n(raw.minProjects),
      minYears: n(raw.minYears),
      hasCertification: raw.hasCertification === true ? true : undefined,
      certKeywords: arr(raw.certKeywords),
      minEducation: raw.minEducation in EDU_LEVELS ? raw.minEducation : undefined,
      githubEvidence: raw.githubEvidence === true ? true : undefined,
      workModes: arr(raw.workModes),
      compareTop: n(raw.compareTop),
    };
    const info = llmInfo();
    return { filters, engine: 'llm', model: `${info.provider}:${info.model}` };
  } catch (e: any) {
    return { filters: rules, engine: 'rules', model: null, warning: `LLM interpretation failed (${e.message}); used rule-based parser.` };
  }
}

export interface AssistantHit {
  candidateId: string;
  reasons: string[];
  score: number;
}

/** Apply filters to real candidate data and explain why each candidate matched. */
export function applyFilters(candidates: CandidateBundle[], f: AssistantFilters): AssistantHit[] {
  const out: AssistantHit[] = [];
  for (const c of candidates) {
    const reasons: string[] = [];
    let score = 0;
    let ok = true;

    if (f.states.length) {
      if (c.state && f.states.includes(c.state)) reasons.push(`Located in ${c.state}`);
      else ok = false;
    }
    if (ok && f.cities.length) {
      if (c.city && f.cities.some((x) => x.toLowerCase() === c.city!.toLowerCase())) reasons.push(`Based in ${c.city}`);
      else ok = false;
    }
    if (ok && f.regions.length) {
      if (f.regions.includes(regionOf(c.state))) reasons.push(`${regionOf(c.state)} India region`);
      else ok = false;
    }
    if (ok && f.skills.length) {
      const per = f.skills.map((s) => {
        const ev = collectSkillEvidence(c, s);
        const demo = ev.filter((e) => isDemonstrated(e) && (f.evidenceSource === 'any' || e.sourceType === f.evidenceSource));
        const has = f.requireEvidence ? demo.length > 0 : ev.some((e) => e.sourceType !== 'education');
        return { s, has, demo, claimed: ev.some((e) => e.sourceType === 'skill') };
      });
      const pass = f.skillMode === 'any' ? per.some((p) => p.has) : per.every((p) => p.has);
      if (!pass) ok = false;
      else
        for (const p of per.filter((x) => x.has)) {
          score += p.demo.length * 2 + (p.claimed ? 1 : 0);
          reasons.push(
            p.demo.length
              ? `${p.s}: ${p.demo.slice(0, 2).map((e) => `${e.evidenceType} "${e.sourceTitle}"`).join('; ')}${p.claimed ? '' : ' (AI-inferred, not listed in skills)'}`
              : `${p.s}: listed in skills (no demonstrated evidence)`
          );
        }
    }
    const x = experienceSummary(c);
    if (ok && f.minInternships !== undefined) {
      if (x.internshipCount >= f.minInternships) reasons.push(`${x.internshipCount} internship${x.internshipCount === 1 ? '' : 's'}`);
      else ok = false;
    }
    if (ok && f.minProjects !== undefined) {
      if (c.projects.length >= f.minProjects) reasons.push(`${c.projects.length} projects`);
      else ok = false;
    }
    if (ok && f.minYears !== undefined) {
      if (x.years >= f.minYears) reasons.push(`${x.years} yrs experience (internships at half weight)`);
      else ok = false;
    }
    if (ok && f.hasCertification) {
      const certs = c.certifications.filter((ct) => !f.certKeywords.length || f.certKeywords.some((k) => `${ct.name} ${ct.issuer}`.toLowerCase().includes(k.toLowerCase())));
      if (certs.length) reasons.push(`Certified: ${certs.map((ct) => ct.name).join(', ')}`);
      else ok = false;
    }
    if (ok && f.githubEvidence) {
      // "Strong" = a repository link plus a substantive description and tech stack. Links are not verified.
      const strong = c.projects.filter((p) => p.githubUrl && p.description.length > 120 && p.technologies.length >= 3);
      const linked = c.projects.filter((p) => p.githubUrl).length;
      if (strong.length >= 1 && linked >= 2) {
        score += strong.length * 2;
        reasons.push(`${linked} GitHub-linked projects, ${strong.length} with detailed descriptions and tech stacks (links provided, not verified)`);
      } else ok = false;
    }
    if (ok && f.minEducation) {
      const lvl = Math.max(0, ...c.education.map((e) => EDU_LEVELS[degreeLevel(e.degree)]));
      if (lvl >= EDU_LEVELS[f.minEducation]) reasons.push(`Education: ${c.education.map((e) => e.degree).join(', ')}`);
      else ok = false;
    }
    if (ok && f.workModes.length) {
      if (!c.preferences.workModes.length || f.workModes.some((m) => c.preferences.workModes.includes(m))) reasons.push(`Work mode: ${c.preferences.workModes.join(', ') || 'flexible'}`);
      else ok = false;
    }
    if (ok) out.push({ candidateId: c.id, reasons, score: score + c.projects.length * 0.1 });
  }
  return out.sort((a, b) => b.score - a.score);
}

export function describeFilters(f: AssistantFilters): string[] {
  const chips: string[] = [];
  if (f.intent === 'compare') chips.push(`Intent: compare top ${f.compareTop || 5}`);
  if (f.intent === 'mandatory_check') chips.push('Intent: check all mandatory JD requirements');
  if (f.skills.length) chips.push(`Skills (${f.skillMode === 'all' ? 'all of' : 'any of'}): ${f.skills.join(', ')}`);
  if (f.requireEvidence && f.skills.length) chips.push(`Requires demonstrated evidence${f.evidenceSource !== 'any' ? ` in ${f.evidenceSource}s` : ''}`);
  if (f.states.length) chips.push(`State: ${f.states.join(', ')}`);
  if (f.cities.length) chips.push(`City: ${f.cities.join(', ')}`);
  if (f.regions.length) chips.push(`Region: ${f.regions.join(', ')}`);
  if (f.minInternships !== undefined) chips.push(`Internships ≥ ${f.minInternships}`);
  if (f.minProjects !== undefined) chips.push(`Projects ≥ ${f.minProjects}`);
  if (f.minYears !== undefined) chips.push(`Experience ≥ ${f.minYears} yrs`);
  if (f.hasCertification) chips.push(`Has certification${f.certKeywords.length ? `: ${f.certKeywords.join(', ')}` : ''}`);
  if (f.githubEvidence) chips.push('Strong GitHub project evidence');
  if (f.minEducation) chips.push(`Education ≥ ${f.minEducation}`);
  if (f.workModes.length) chips.push(`Work mode: ${f.workModes.join(', ')}`);
  return chips;
}
