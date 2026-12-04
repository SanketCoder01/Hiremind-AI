/**
 * Resume auto-fill (rule-based, no LLM).
 * Reads the text of an uploaded resume and suggests profile entries: skills, education,
 * projects, internships, certifications and links. Nothing is saved automatically: the
 * candidate reviews the suggestions, unticks anything wrong, and then saves.
 */
import { canonicalSkill, detectSkillsInText, skillDef } from './taxonomy.js';

export interface ResumeSuggestions {
  skills: string[];
  education: { degree: string; specialization?: string; institution: string; startYear?: number; graduationYear: number; score?: string }[];
  /** `missing` lists required fields the resume did not contain, so the candidate can fill them in. */
  projects: { title: string; description: string; technologies: string[]; startDate?: string; endDate?: string; githubUrl?: string; liveUrl?: string; missing: string[] }[];
  internships: { organization: string; role: string; kind: 'internship' | 'full-time'; startDate: string; endDate?: string; responsibilities?: string; technologies: string[]; missing: string[] }[];
  certifications: { name: string; issuer: string; issueDate?: string }[];
  links: { githubUrl?: string; linkedinUrl?: string; portfolioUrl?: string };
  summary?: string;
}

type Section = 'summary' | 'education' | 'projects' | 'experience' | 'certifications' | 'skills' | 'other' | 'none';

const HEADINGS: [Section, RegExp][] = [
  ['summary', /^(summary|professional summary|career objective|objective|profile|about me)$/i],
  ['education', /^(education|academic (details|background|qualifications?)|educational qualifications?|qualifications?)$/i],
  ['projects', /^((academic|personal|major|key|technical|academic (and|&) personal|selected|notable|college|mini|final year)\s+)?projects?( (and|&) (achievements|publications))?$|^project (experience|work|details)$/i],
  ['experience', /^((work|professional|industry|internship|relevant|job)\s+)?(experience|internships?|employment( history)?)( (and|&) (internships?|training))?$|^internships? (and|&) (training|experience)$|^training$/i],
  ['certifications', /^(certifications?|certificates?|courses|licen[cs]es? (and|&) certifications?|online courses)$/i],
  ['skills', /^((technical|key|core)\s+)?skills( (and|&) (tools|technologies))?$|^technologies$|^tech stack$/i],
  ['other', /^(achievements?|awards?|hobbies|interests|languages( known)?|declaration|personal (details|information)|contact|extra[- ]curricular( activities)?|positions? of responsibility|publications?|references?|strengths)$/i],
];

const MONTHS: Record<string, string> = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', sept: '09', oct: '10', nov: '11', dec: '12' };
const BULLET = /^[\s•●▪◦‣\-–—*·>]+/;
const URL_RE = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,;)|]*)?)/gi;
const DEGREE_RE = /\b(b\.?\s?tech|b\.?\s?e\b|bachelor(?:'s)?(?: of)?[^,|\n]*|m\.?\s?tech|m\.?\s?e\b|master(?:'s)?(?: of)?[^,|\n]*|mca|bca|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|m\.?\s?com|mba|bba|ph\.?\s?d|diploma[^,|\n]*|hsc|ssc|12th|10th|higher secondary|secondary school)/i;
const INSTITUTE_RE = /(college|university|institute|school|academy|vidyalaya|iit|nit|iiit|polytechnic)/i;
const ISSUERS = ['Coursera', 'Udemy', 'NPTEL', 'edX', 'AWS', 'Amazon Web Services', 'Google', 'Microsoft', 'IBM', 'Oracle', 'Cisco', 'HackerRank', 'Infosys', 'Meta', 'LinkedIn', 'Great Learning', 'Simplilearn', 'freeCodeCamp', 'Kaggle', 'DeepLearning.AI', 'Salesforce', 'Red Hat', 'TCS', 'Wipro', 'Scaler', 'GeeksforGeeks', 'Postman', 'MongoDB'];

const clean = (s: string) => s.replace(BULLET, '').replace(/\s+/g, ' ').trim();

function headingOf(line: string): Section | null {
  const t = line.replace(/[:\-–—_=*#|]+$/g, '').replace(/^[#*\s]+/, '').trim();
  if (!t || t.length > 45) return null;
  for (const [s, re] of HEADINGS) if (re.test(t)) return s;
  return null;
}

function splitSections(text: string): Record<Section, string[]> {
  const out: Record<Section, string[]> = { summary: [], education: [], projects: [], experience: [], certifications: [], skills: [], other: [], none: [] };
  let cur: Section = 'none';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      out[cur].push('');
      continue;
    }
    const h = headingOf(line);
    if (h) {
      cur = h;
      continue;
    }
    out[cur].push(line);
  }
  return out;
}

/** "Jan 2024", "01/2024", "2024" → "2024-01" (month defaults to 01). */
function toYm(s: string): string | undefined {
  const m = s.match(/\b([a-z]{3,9})\.?\s*['’]?(\d{2,4})\b/i);
  if (m) {
    const key = m[1].toLowerCase();
    const mon = MONTHS[key.slice(0, 3)] && (key.length === 3 || 'january february march april may june july august september sept october november december'.split(' ').some((full) => full.startsWith(key))) ? MONTHS[key.slice(0, 3)] : undefined;
    if (mon) return `${m[2].length === 2 ? `20${m[2]}` : m[2]}-${mon}`;
  }
  const m2 = s.match(/\b(0?[1-9]|1[0-2])[/-](\d{4})\b/);
  if (m2) return `${m2[2]}-${m2[1].padStart(2, '0')}`;
  const m3 = s.match(/\b(19|20)\d{2}\b/);
  return m3 ? `${m3[0]}-01` : undefined;
}

/** Find a date range like "Jun 2024 – Aug 2024" or "2023 - Present". */
function dateRange(s: string): { start?: string; end?: string } {
  const mon = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s*[\'’]?\\d{2,4}|\\d{1,2}[/-]\\d{4}|(?:19|20)\\d{2}';
  const re = new RegExp(`(${mon})\\s*(?:-|–|—|to|till|until)\\s*(${mon}|present|current|now|ongoing|till date)`, 'i');
  const m = s.match(re);
  if (m) return { start: toYm(m[1]), end: /present|current|now|ongoing|till date/i.test(m[2]) ? undefined : toYm(m[2]) };
  const single = s.match(new RegExp(mon, 'i'));
  return single ? { start: toYm(single[0]) } : {};
}

/** Group lines into entries: a new entry starts after a blank line or at a non-bullet line that follows bullets. */
function entries(lines: string[]): string[][] {
  const out: string[][] = [];
  let cur: string[] = [];
  let sawBullet = false;
  for (const l of lines) {
    if (!l) {
      if (cur.length) out.push(cur);
      cur = [];
      sawBullet = false;
      continue;
    }
    const isBullet = BULLET.test(l) && /^[\s•●▪◦‣\-–—*·>]/.test(l);
    if (!isBullet && sawBullet && cur.length) {
      out.push(cur);
      cur = [];
      sawBullet = false;
    }
    if (isBullet) sawBullet = true;
    cur.push(l);
  }
  if (cur.length) out.push(cur);
  return out;
}

function urlsIn(text: string): string[] {
  return [...text.matchAll(URL_RE)]
    .map((m) => m[1].replace(/[.)\]]+$/, ''))
    .filter((u) => /\.[a-z]{2,}/i.test(u) && !/@/.test(u))
    .filter((u) => !['socket.io', 'chart.js', 'three.js', 'd3.js', 'p5.js', 'nuxt.js', 'ml5.js', 'pdf.js'].includes(u.toLowerCase()))
    // A bare word with capitals ("Socket.io", "Chart.js") is a library name, not a website.
    .filter((u) => /^(https?:\/\/|www\.)/i.test(u) || u.includes('/') || u === u.toLowerCase())
    // "Node.js", "Next.js", "Vue.js" are skills, not websites.
    .filter((u) => !/^(?:https?:\/\/)?[^/]+\.(js|ts|jsx|tsx|py|java|sql|cpp)(\/|$)/i.test(u) && !skillDef(u.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')))
    .map((u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`));
}

const stripUrls = (text: string) => text.replace(/\b(?:https?:\/\/)?(?:www\.)?(?:github|linkedin|gitlab)\.com\/\S*/gi, ' ').replace(/https?:\/\/\S+/gi, ' ');
const skillsIn = (text: string) => [...new Set(detectSkillsInText(stripUrls(text)).map((h) => h.skill))];

function parseSkillsSection(lines: string[]): string[] {
  const out = new Set<string>();
  for (const l of lines) {
    const body = l.includes(':') ? l.split(':').slice(1).join(':') : l;
    for (const part of body.split(/[,|•;/]+/)) {
      const p = clean(part).replace(/\(.*?\)/g, '').trim();
      if (!p || p.length > 30) continue;
      const c = canonicalSkill(p);
      if (skillDef(c)) out.add(c);
    }
    for (const s of skillsIn(l)) out.add(s);
  }
  return [...out];
}

function parseEducation(lines: string[]): ResumeSuggestions['education'] {
  const out: ResumeSuggestions['education'] = [];
  for (const e of entries(lines)) {
    const text = e.map(clean).join(' | ');
    const deg = text.match(DEGREE_RE);
    if (!deg) continue;
    const years = [...text.matchAll(/\b(19[89]\d|20[0-4]\d)\b/g)].map((m) => Number(m[1]));
    if (!years.length) continue;
    const inst = e.map(clean).find((l) => INSTITUTE_RE.test(l)) || e.map(clean).find((l) => !DEGREE_RE.test(l)) || '';
    const institution = inst.replace(/\b(19|20)\d{2}\b.*$/, '').replace(/[|,–—-]+\s*$/, '').trim();
    if (institution.length < 2) continue;
    const degreeText = clean(deg[0]).replace(/\s+in\s+.*$/i, '').slice(0, 80);
    const spec = text.match(/\b(?:in|–|-)\s+(computer science(?: (?:and|&) engineering)?|information technology|electronics(?: (?:and|&) telecommunication)?|mechanical(?: engineering)?|civil(?: engineering)?|electrical(?: engineering)?|artificial intelligence(?: (?:and|&) (?:data science|machine learning))?|data science|computer engineering|it)\b/i);
    const score = text.match(/\b(?:cgpa|gpa|sgpa|cpi)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)(?:\s*\/\s*10)?|\b(\d{2}(?:\.\d{1,2})?)\s*%/i);
    out.push({
      degree: degreeText.length >= 2 ? degreeText : 'Degree',
      specialization: spec ? spec[1].replace(/\b\w/g, (c) => c.toUpperCase()) : undefined,
      institution: institution.slice(0, 160),
      startYear: years.length > 1 ? Math.min(...years) : undefined,
      graduationYear: Math.max(...years),
      score: score ? (score[1] ? `${score[1]} CGPA` : `${score[2]}%`) : undefined,
    });
  }
  return out.slice(0, 6);
}

// ---------- Projects & internships: keep the candidate's own words ----------
const isBulletLine = (l: string) => /^[\s]*[•●▪◦‣\-–—*·>➢➤✓✔]\s*/.test(l);
const stripBullet = (l: string) => l.replace(/^[\s]*[•●▪◦‣\-–—*·>➢➤✓✔]+\s*/, '').trim();
const DATE_RANGE_RE = /(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*['’]?\d{2,4}|\b\d{1,2}[/-]\d{4}|\b(?:19|20)\d{2})\s*(?:-|–|—|to|till|until)\s*(\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*['’]?\d{2,4}|\b\d{1,2}[/-]\d{4}|\b(?:19|20)\d{2}|present|current|now|ongoing|till date)/i;

const TECH_LINE_RE = /^(tech(nologies)?( used)?|tools( used)?|tech stack|stack|built with|skills used)\s*[:\-]/i;
const isMetaLine = (l: string) => TECH_LINE_RE.test(stripBullet(l)) || /^(https?:\/\/|www\.|github\.com\/)\S+$/i.test(l.trim()) || /^(github|link|demo|live|repo(sitory)?)\s*[:\-]/i.test(l.trim());

/**
 * PDF text often breaks one sentence over two lines, and sometimes puts a bullet symbol on
 * its own line. Join those pieces back together so each bullet stays one complete line.
 */
function joinWrapped(lines: string[]): string[] {
  const out: string[] = [];
  let pendingBullet = false;
  for (const raw of lines) {
    const l = raw.replace(/\s+$/, '');
    if (!l.trim()) {
      out.push('');
      pendingBullet = false;
      continue;
    }
    if (/^[\s]*[•●▪◦‣\-–—*·➢➤✓✔]+\s*$/.test(l)) {
      pendingBullet = true; // lone bullet symbol: attach to the next line
      continue;
    }
    if (pendingBullet) {
      out.push('• ' + l.trim());
      pendingBullet = false;
      continue;
    }
    const prev = out.length ? out[out.length - 1] : '';
    const continues =
      !!prev &&
      !isBulletLine(l) &&
      !isMetaLine(l) &&
      !isMetaLine(prev) &&
      !DATE_RANGE_RE.test(l) &&
      (/^[a-z0-9(&,]/.test(l.trim()) || /(,|-|–|\band|\bor|\bof|\bwith|\busing|\bthe|\bto|\bfor|\bin|\bon|\ba)$/i.test(prev.trim())) &&
      !/[.!?:]$/.test(prev.trim());
    if (continues) out[out.length - 1] = `${prev.trim()} ${l.trim()}`;
    else out.push(l.trim());
  }
  return out;
}

/** A line that starts a new project / job (a title line, not a description line). */
function looksLikeHeader(l: string): boolean {
  if (isBulletLine(l) || isMetaLine(l)) return false;
  if (DATE_RANGE_RE.test(l)) return true;
  const words = l.trim().split(/\s+/).length;
  return words <= 14 && l.length <= 110 && !/[.!?]$/.test(l.trim());
}

/** Split a section into items: [header lines..., body lines...]. A header after body lines starts a new item. */
function blocks(lines: string[]): { head: string[]; body: string[] }[] {
  const out: { head: string[]; body: string[] }[] = [];
  let cur: { head: string[]; body: string[] } | null = null;
  for (const l of joinWrapped(lines)) {
    if (!l) continue;
    const header = looksLikeHeader(l);
    if (!cur || (header && cur.body.length > 0)) {
      cur = { head: [], body: [] };
      out.push(cur);
    }
    if (header && cur.body.length === 0 && cur.head.length < 3) cur.head.push(l);
    else cur.body.push(l);
  }
  return out.filter((b) => b.head.length || b.body.length);
}

/** Body lines exactly as written; bullets keep a "• " prefix and their own line. */
const verbatim = (body: string[]) => body.map((l) => (isBulletLine(l) ? `• ${stripBullet(l)}` : l.trim())).join('\n').trim();

function removeDates(s: string) {
  return s.replace(DATE_RANGE_RE, '').replace(/\(\s*\)|\[\s*\]/g, '').replace(/\s*[|,–—-]\s*$/, '').replace(/^\s*[|,–—-]\s*/, '').replace(/\s{2,}/g, ' ').trim();
}

function parseProjects(lines: string[]): ResumeSuggestions['projects'] {
  const out: ResumeSuggestions['projects'] = [];
  for (const b of blocks(lines)) {
    const headText = b.head.join(' | ');
    const all = [...b.head, ...b.body].join('\n');
    const { start, end } = dateRange(headText);
    const headNoDates = removeDates(b.head[0] || '');
    // "Title | React, Node" · "Title – one-line description" · "Title: description"
    const parts = headNoDates.split(/\s+[|–—]\s+|\s+-\s+|:\s+/);
    let title = (parts[0] || '').replace(/\((?:github|link|live|demo)\)/gi, '').trim();
    const headRest = parts.slice(1).join(' – ').trim();
    if (!title && b.body.length) title = stripBullet(b.body[0]).split(/[.:]/)[0].slice(0, 120);
    const techLine = [...b.head.slice(1), ...b.body].find((l) => TECH_LINE_RE.test(stripBullet(l)));
    // Tech-stack and link lines feed technologies / links, not the description.
    const bodyLines = b.body.filter((l) => !isMetaLine(l));
    const extraHead = b.head.slice(1).filter((l) => l !== techLine && !DATE_RANGE_RE.test(l));
    let description = verbatim([...extraHead, ...bodyLines]);
    const headIsTechList = !!headRest && headRest.split(/[,/]/).every((x) => skillDef(canonicalSkill(x.trim())));
    // A short subtitle ("HireMind AI – Recruitment Platform") stays part of the title, exactly as
    // written; a longer sentence after the title is the start of the description.
    const restIsSentence = !!headRest && (headRest.split(/\s+/).length >= 8 || /[.!?]$/.test(headRest));
    if (headRest && !headIsTechList && !restIsSentence && headNoDates.length <= 120) title = headNoDates.replace(/\((?:github|link|live|demo)\)/gi, '').trim();
    else if (headRest && !headIsTechList) description = description ? `${headRest}\n${description}` : headRest;
    description = stripUrls(description).replace(/[ \t]{2,}/g, ' ').replace(/\s+\n/g, '\n').trim();
    // Items written in a "Tech Stack:" line (or after the title) are kept exactly as written,
    // even ones the skill list does not know; skills found in the text are added after them.
    const listed = (line: string) =>
      stripUrls(line.includes(':') ? line.split(':').slice(1).join(':') : line)
        .split(/[,|/;•]+/)
        .map((x) => stripBullet(x).replace(/\.$/, '').trim())
        .filter((x) => x.length >= 1 && x.length <= 30)
        .map(canonicalSkill);
    const technologies = [...new Set([...(techLine ? listed(stripBullet(techLine)) : []), ...(headIsTechList ? listed(headRest) : []), ...skillsIn(all)])];
    if (title.length < 2 && description.length < 20) continue;
    const urls = urlsIn(all);
    const missing: string[] = [];
    if (title.length < 2) missing.push('title');
    if (description.length < 20) missing.push('description');
    out.push({
      title: title.slice(0, 120),
      description: description.slice(0, 3000),
      technologies: technologies.slice(0, 20),
      startDate: start,
      endDate: end,
      githubUrl: urls.find((u) => /github\.com\/[^/]+\/[^/]+/i.test(u)),
      liveUrl: urls.find((u) => !/github\.com|linkedin\.com/i.test(u)),
      missing,
    });
  }
  return out.slice(0, 12);
}

const ROLE_RE = /\b(intern(ship)?|developer|engineer|analyst|trainee|associate|designer|consultant|assistant|scientist|manager|lead|programmer|executive|specialist|architect|administrator|tester|qa|apprentice|fellow|volunteer|coordinator|researcher)\b/i;

function parseExperience(lines: string[]): ResumeSuggestions['internships'] {
  const out: ResumeSuggestions['internships'] = [];
  for (const b of blocks(lines)) {
    const headText = b.head.join(' | ');
    const { start, end } = dateRange([...b.head, ...b.body.slice(0, 1)].join(' '));
    const pieces = b.head
      .map(removeDates)
      .flatMap((h) => {
        const at = h.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
        return at ? [at[1], at[2]] : h.split(/\s+[|–—]\s+|\s+-\s+|,\s+(?=[A-Z])/);
      })
      .map((x) => x.replace(/^[|,\s]+|[|,\s]+$/g, '').trim())
      .filter((x) => x.length > 1 && !/^(remote|on-?site|hybrid|full[- ]time|part[- ]time)$/i.test(x));
    const roleIdx = pieces.findIndex((x) => ROLE_RE.test(x));
    const role = roleIdx >= 0 ? pieces[roleIdx] : pieces[1] || '';
    const organization = pieces.find((_, i) => i !== (roleIdx >= 0 ? roleIdx : 1)) || '';
    if (!role && !organization && !b.body.length) continue;
    const responsibilities = stripUrls(verbatim(b.body)).trim();
    const missing: string[] = [];
    if (role.length < 2) missing.push('role');
    if (organization.length < 2) missing.push('organization');
    if (!start) missing.push('startDate');
    out.push({
      organization: organization.slice(0, 120),
      role: role.slice(0, 120),
      kind: /intern|trainee|apprentice/i.test(`${role} ${headText}`) ? 'internship' : 'full-time',
      startDate: start || '',
      endDate: end,
      responsibilities: responsibilities.slice(0, 3000) || undefined,
      technologies: skillsIn([...b.head, ...b.body].join(' ')).slice(0, 20),
      missing,
    });
  }
  return out.slice(0, 10);
}

function parseCertifications(lines: string[]): ResumeSuggestions['certifications'] {
  const out: ResumeSuggestions['certifications'] = [];
  for (const l of lines.map(clean).filter(Boolean)) {
    if (l.length < 4 || l.length > 200) continue;
    const issuer = ISSUERS.find((i) => new RegExp(`\\b${i.replace(/[.]/g, '\\.')}\\b`, 'i').test(l));
    let name = l.replace(/\((?:[^)]*)\)\s*$/, '').split(/\s[|–—-]\s|\s(?:by|from|offered by|issued by)\s/i)[0].trim();
    if (name.length < 2) name = l;
    const date = toYm(l);
    out.push({ name: name.slice(0, 160), issuer: issuer || 'Not specified', issueDate: /\b(19|20)\d{2}\b/.test(l) ? date : undefined });
  }
  return out.slice(0, 12);
}

export function parseResume(text: string): ResumeSuggestions {
  const t = (text || '').replace(/ /g, ' ');
  const sec = splitSections(t);
  const urls = urlsIn(t);
  const github = urls.find((u) => /github\.com\/[^/\s]+\/?$/i.test(u)) || urls.find((u) => /github\.com/i.test(u));
  const linkedin = urls.find((u) => /linkedin\.com\/in\//i.test(u));
  const portfolio = urls.find((u) => !/github\.com|linkedin\.com|mailto:|gmail|leetcode|hackerrank|codechef|codeforces/i.test(u));
  const skills = new Set<string>([...parseSkillsSection(sec.skills), ...skillsIn(t)]);
  const summary = sec.summary.filter(Boolean).map(clean).join(' ').slice(0, 1500);
  return {
    skills: [...skills].slice(0, 40),
    education: parseEducation(sec.education),
    projects: parseProjects(sec.projects),
    internships: parseExperience(sec.experience),
    certifications: parseCertifications(sec.certifications),
    links: { githubUrl: github?.replace(/\/$/, ''), linkedinUrl: linkedin, portfolioUrl: portfolio },
    summary: summary.length > 30 ? summary : undefined,
  };
}
