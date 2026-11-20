/**
 * Rule-based JD extractor. Used when no LLM is configured, or as a
 * fallback if the LLM response fails validation. Results are always labelled engine="rules".
 */
import { randomUUID } from 'node:crypto';
import { CITY_STATE, INDIAN_STATES, detectSkillsInText, degreeLevel, FIELD_KEYWORDS, type EduLevel } from './taxonomy.js';
import type { JDAnalysis, Priority, Requirement } from './types.js';

const MANDATORY_HEAD = /(must[\s-]?have|mandatory|required|requirements|qualifications|eligibility|what we('| a)re looking for|who you are|key skills|skills required|essential)/i;
const PREFERRED_HEAD = /(nice[\s-]?to[\s-]?have|good[\s-]?to[\s-]?have|preferred|bonus|plus|desirable|added advantage)/i;
const OPTIONAL_HEAD = /(optional|not required but)/i;
const RESP_HEAD = /(responsibilit|what you('| wi)ll do|role overview|duties|day[\s-]to[\s-]day|you will)/i;
const ABOUT_HEAD = /(about (us|the company)|company overview|benefits|perks|why join|how to apply|compensation|salary)/i;

const inlinePriority = (line: string): Priority | null => {
  if (/(nice to have|good to have|preferred|is a plus|added advantage|bonus|desirable|would be a plus)/i.test(line)) return 'preferred';
  if (/\b(optional)\b/i.test(line)) return 'optional';
  if (/(must|mandatory|required|strong (knowledge|experience)|proficien)/i.test(line)) return 'mandatory';
  return null;
};

const isHeading = (line: string) => {
  const t = line.trim().replace(/^#+\s*/, '');
  return t.length > 0 && t.length < 70 && (/:$/.test(t) || /^[A-Z][A-Za-z'’ &/()-]+$/.test(t)) && !/^[-*•]/.test(t) && t.split(' ').length <= 8;
};

const clean = (l: string) => l.replace(/^\s*([-*•●▪◦]|\d+[.)])\s*/, '').trim();

export function extractWithRules(raw: string, fallbackTitle = 'Untitled role'): JDAnalysis {
  const text = raw.replace(/\r/g, '');
  const lines = text.split('\n').map((l) => l.trimEnd());

  // ---- Title
  let jobTitle = '';
  const tm = text.match(/(?:job title|position|role|designation)\s*[:\-–]\s*(.+)/i);
  if (tm) jobTitle = tm[1].trim();
  if (!jobTitle) {
    const first = lines.find((l) => l.trim().length > 3);
    if (first && first.trim().length < 80 && !/:$/.test(first.trim())) jobTitle = clean(first);
  }
  jobTitle = (jobTitle || fallbackTitle).replace(/^job description\s*[-:–]?\s*/i, '').slice(0, 120);

  // ---- Walk sections
  type Section = 'mandatory' | 'preferred' | 'optional' | 'resp' | 'about' | 'none';
  let section: Section = 'none';
  const responsibilities: string[] = [];
  const reqLines: { line: string; priority: Priority }[] = [];
  const summaryLines: string[] = [];

  for (const l of lines) {
    const line = l.trim();
    if (!line) continue;
    if (isHeading(line)) {
      if (PREFERRED_HEAD.test(line)) section = 'preferred';
      else if (OPTIONAL_HEAD.test(line)) section = 'optional';
      else if (RESP_HEAD.test(line)) section = 'resp';
      else if (MANDATORY_HEAD.test(line)) section = 'mandatory';
      else if (ABOUT_HEAD.test(line)) section = 'about';
      else section = 'none';
      continue;
    }
    const c = clean(line);
    if (section === 'resp') responsibilities.push(c);
    else if (section === 'mandatory' || section === 'preferred' || section === 'optional') {
      reqLines.push({ line: c, priority: inlinePriority(c) === 'preferred' ? 'preferred' : section === 'mandatory' ? inlinePriority(c) || 'mandatory' : section });
    } else if (section === 'none') {
      const p = inlinePriority(c);
      if (p) reqLines.push({ line: c, priority: p });
      else if (summaryLines.length < 3 && c.length > 40) summaryLines.push(c);
    }
  }

  const requirements: Requirement[] = [];
  const add = (r: Omit<Requirement, 'id'>) => requirements.push({ id: randomUUID(), ...r });
  const seenSkills = new Map<string, Requirement>();
  const rank: Record<Priority, number> = { mandatory: 3, preferred: 2, optional: 1 };

  // ---- Skills (from requirement lines first, then responsibilities as preferred signals)
  for (const { line, priority } of reqLines) {
    if (/certif/i.test(line)) continue; // handled below
    for (const hit of detectSkillsInText(line)) {
      const existing = seenSkills.get(hit.skill);
      if (existing) {
        if (rank[priority] > rank[existing.priority]) existing.priority = priority;
        continue;
      }
      const r: Requirement = { id: randomUUID(), category: 'skill', priority, label: hit.skill, skill: hit.skill, source: line };
      seenSkills.set(hit.skill, r);
      requirements.push(r);
    }
  }
  for (const line of responsibilities) {
    for (const hit of detectSkillsInText(line)) {
      if (seenSkills.has(hit.skill)) continue;
      const r: Requirement = { id: randomUUID(), category: 'skill', priority: 'preferred', label: hit.skill, skill: hit.skill, source: line };
      seenSkills.set(hit.skill, r);
      requirements.push(r);
    }
  }
  // If the JD had no structure at all, scan the whole text.
  if (seenSkills.size === 0) {
    for (const hit of detectSkillsInText(text)) {
      const r: Requirement = { id: randomUUID(), category: 'skill', priority: 'mandatory', label: hit.skill, skill: hit.skill, source: 'Detected in JD text' };
      seenSkills.set(hit.skill, r);
      requirements.push(r);
    }
  }

  // ---- Education
  const eduLine = lines.find((l) => /(b\.?\s?tech|b\.?\s?e\b|bachelor|master|m\.?\s?tech|mca|bca|b\.?\s?sc|m\.?\s?sc|degree|graduate|ph\.?d|diploma)/i.test(l));
  if (eduLine) {
    const levels: EduLevel[] = [];
    for (const part of eduLine.split(/[\/,]| or /i)) {
      const lv = degreeLevel(part);
      if (lv !== 'any') levels.push(lv);
    }
    const order: EduLevel[] = ['any', 'diploma', 'bachelor', 'master', 'phd'];
    const minLevel = levels.length ? levels.sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] : 'bachelor';
    const fields = Object.keys(FIELD_KEYWORDS).filter((f) =>
      FIELD_KEYWORDS[f].some((k) => k.length > 2 && new RegExp(`(?<![a-z])${k.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&')}(?![a-z])`, 'i').test(eduLine))
    );
    const pr = inlinePriority(eduLine) || (/preferred/i.test(eduLine) ? 'preferred' : 'mandatory');
    add({
      category: 'education',
      priority: pr,
      label: `${minLevel === 'any' ? 'Any' : minLevel[0].toUpperCase() + minLevel.slice(1)}'s degree${fields.length ? ' in ' + fields.join(' / ') : ''}`.replace("Phd's", 'PhD').replace("Diploma's degree", 'Diploma'),
      minLevel,
      fields,
      source: clean(eduLine),
    });
  }

  // ---- Experience
  const expMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(\d+(?:\.\d+)?)?\s*\+?\s*years?/i);
  const fresher = /(fresher|freshers|0\s*(?:-|–|to)\s*\d+\s*years?|entry[\s-]level|recent graduates?)/i.test(text);
  const internMatch = text.match(/(?:at least|minimum|min\.?)\s*(\d+|one|two|three)\s*internships?/i) || text.match(/(\d+|one|two|three)\+?\s*internships?/i);
  const words: Record<string, number> = { one: 1, two: 2, three: 3 };
  if (expMatch || fresher || internMatch) {
    const minYears = fresher && (!expMatch || Number(expMatch[1]) === 0) ? 0 : expMatch ? Number(expMatch[1]) : 0;
    const maxYears = expMatch?.[2] ? Number(expMatch[2]) : undefined;
    const minInternships = internMatch ? words[internMatch[1].toLowerCase()] || Number(internMatch[1]) : undefined;
    const srcLine = lines.find((l) => /years?|fresher|internship|entry[\s-]level/i.test(l)) || '';
    add({
      category: 'experience',
      priority: inlinePriority(srcLine) === 'preferred' ? 'preferred' : 'mandatory',
      label:
        minYears > 0
          ? `${minYears}${maxYears ? '–' + maxYears : '+'} years of experience`
          : minInternships
            ? `At least ${minInternships} internship${minInternships > 1 ? 's' : ''}`
            : 'Freshers / entry level welcome',
      minYears,
      maxYears,
      minInternships,
      source: clean(srcLine),
    });
  }

  // ---- Location & work mode
  const cities = Object.keys(CITY_STATE).filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(text));
  const states = INDIAN_STATES.filter((s) => new RegExp(`\\b${s}\\b`, 'i').test(text) && !cities.some((c) => c.toLowerCase() === s.toLowerCase() || CITY_STATE[c] === s));
  const modes: ('remote' | 'hybrid' | 'onsite')[] = [];
  if (/\bremote\b|work from home|wfh/i.test(text)) modes.push('remote');
  if (/\bhybrid\b/i.test(text)) modes.push('hybrid');
  if (/on[\s-]?site|in[\s-]office|work from office|wfo/i.test(text)) modes.push('onsite');
  if (cities.length || states.length || modes.length) {
    const locLine = lines.find((l) => /location|based in|remote|hybrid|on[\s-]?site/i.test(l)) || '';
    const parts = [...cities, ...states];
    add({
      category: 'location',
      priority: modes.length === 1 && modes[0] === 'remote' ? 'optional' : 'mandatory',
      label: `${parts.length ? parts.join(', ') : 'Any location'}${modes.length ? ' · ' + modes.map((m) => (m === 'onsite' ? 'On-site' : m[0].toUpperCase() + m.slice(1))).join(' / ') : ''}`,
      cities,
      states,
      workModes: modes,
      source: clean(locLine),
    });
  }

  // ---- Certifications
  for (const l of lines) {
    if (!/certif/i.test(l)) continue;
    const c = clean(l);
    const pr = inlinePriority(c) || 'preferred';
    const skillsHere = detectSkillsInText(c).map((h) => h.skill);
    const keywords = c
      .replace(/certifi(ed|cation)s?|such as|e\.g\.|preferred|is a plus|nice to have|any|relevant|in/gi, ' ')
      .split(/[,/()]| or | and /i)
      .map((s) => s.trim())
      .filter((s) => s.length > 2)
      .slice(0, 4);
    add({ category: 'certification', priority: pr === 'mandatory' ? 'mandatory' : pr, label: c.slice(0, 120), keywords: [...new Set([...skillsHere, ...keywords])], source: c });
  }

  // ---- Employment type
  const employmentType: string[] = [];
  if (/full[\s-]?time/i.test(text)) employmentType.push('Full-time');
  if (/part[\s-]?time/i.test(text)) employmentType.push('Part-time');
  if (/\binternship\b|\bintern\b/i.test(text)) employmentType.push('Internship');
  if (/contract|freelance/i.test(text)) employmentType.push('Contract');
  if (!employmentType.length) employmentType.push('Full-time');

  // ---- Other requirement lines without detectable skills
  for (const { line, priority } of reqLines) {
    if (/certif|years?|degree|b\.?\s?tech|bachelor|location|based in/i.test(line)) continue;
    if (detectSkillsInText(line).length) continue;
    if (line.length < 12) continue;
    add({ category: 'other', priority: priority === 'mandatory' ? 'preferred' : priority, label: line.slice(0, 140), source: line });
  }

  return {
    jobTitle,
    summary: summaryLines.join(' ').slice(0, 400),
    employmentType,
    responsibilities: responsibilities.slice(0, 15),
    requirements,
  };
}
