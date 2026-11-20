import { randomUUID } from 'node:crypto';
import { extractWithRules } from './jdRules.js';
import { complete, llmAvailable, llmInfo, parseJsonLoose } from './llm.js';
import { canonicalSkill, type EduLevel } from './taxonomy.js';
import type { AnalysisResult, JDAnalysis, Priority, ReqCategory, Requirement } from './types.js';

const SYSTEM = `You are a precise recruitment analyst. Extract structured hiring requirements from a job description.
Rules:
- Only extract what the JD actually states. Never invent requirements.
- priority: "mandatory" for must-have/required items, "preferred" for nice-to-have/preferred/plus items, "optional" for explicitly optional items.
- category is one of: skill, education, experience, location, certification, employment, other.
- For skill requirements put ONE technology per item in "skill" (e.g. "React", "AWS", "Docker").
- education: minLevel one of any|diploma|bachelor|master|phd, fields e.g. ["Computer Science","Information Technology"].
- experience: minYears (number, 0 for freshers), optional maxYears, optional minInternships.
- location: cities, states (Indian states), workModes subset of ["remote","hybrid","onsite"].
- certification: keywords array.
- "source" must quote the JD line the requirement came from.
Respond with ONLY a JSON object:
{"jobTitle":string,"summary":string,"employmentType":string[],"responsibilities":string[],
 "requirements":[{"category":string,"priority":string,"label":string,"skill"?:string,"minLevel"?:string,"fields"?:string[],"minYears"?:number,"maxYears"?:number,"minInternships"?:number,"cities"?:string[],"states"?:string[],"workModes"?:string[],"keywords"?:string[],"source"?:string}]}`;

const CATS: ReqCategory[] = ['skill', 'education', 'experience', 'location', 'certification', 'employment', 'other'];
const PRIS: Priority[] = ['mandatory', 'preferred', 'optional'];
const LEVELS: EduLevel[] = ['any', 'diploma', 'bachelor', 'master', 'phd'];
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x: string) => x.trim()) : undefined);
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : undefined);

/** Validate & normalise an analysis object (from LLM or from a recruiter edit). */
export function sanitizeAnalysis(input: any): JDAnalysis {
  if (!input || typeof input !== 'object') throw new Error('Analysis must be an object');
  const reqs: Requirement[] = [];
  for (const r of Array.isArray(input.requirements) ? input.requirements : []) {
    if (!r || typeof r !== 'object') continue;
    const category: ReqCategory = CATS.includes(r.category) ? r.category : 'other';
    const priority: Priority = PRIS.includes(r.priority) ? r.priority : 'preferred';
    const label = String(r.label || r.skill || '').trim().slice(0, 200);
    if (!label) continue;
    const req: Requirement = { id: typeof r.id === 'string' && r.id ? r.id : randomUUID(), category, priority, label };
    if (category === 'skill') req.skill = canonicalSkill(String(r.skill || label));
    if (category === 'education') {
      req.minLevel = LEVELS.includes(r.minLevel) ? r.minLevel : 'bachelor';
      req.fields = arr(r.fields) || [];
    }
    if (category === 'experience') {
      req.minYears = num(r.minYears) ?? 0;
      req.maxYears = num(r.maxYears);
      req.minInternships = num(r.minInternships);
    }
    if (category === 'location') {
      req.cities = arr(r.cities) || [];
      req.states = arr(r.states) || [];
      req.workModes = (arr(r.workModes) || []).filter((m) => ['remote', 'hybrid', 'onsite'].includes(m)) as Requirement['workModes'];
    }
    if (category === 'certification') req.keywords = arr(r.keywords) || [label];
    if (typeof r.source === 'string') req.source = r.source.slice(0, 400);
    reqs.push(req);
  }
  // de-duplicate skills
  const seen = new Set<string>();
  const deduped = reqs.filter((r) => {
    if (r.category !== 'skill') return true;
    const k = r.skill!.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return {
    jobTitle: String(input.jobTitle || 'Untitled role').slice(0, 160),
    summary: String(input.summary || '').slice(0, 1000),
    employmentType: arr(input.employmentType) || [],
    responsibilities: (arr(input.responsibilities) || []).slice(0, 25),
    requirements: deduped,
  };
}

export async function analyzeJD(text: string, fallbackTitle?: string): Promise<AnalysisResult> {
  const warnings: string[] = [];
  if (text.trim().length < 80) warnings.push('The JD text is very short; extraction may be incomplete.');
  if (llmAvailable()) {
    const info = llmInfo();
    try {
      const out = await complete(SYSTEM, `Job description:\n"""\n${text.slice(0, 24000)}\n"""`, { json: true });
      const analysis = sanitizeAnalysis(parseJsonLoose(out));
      if (!analysis.requirements.length) throw new Error('LLM returned no requirements');
      return { analysis, engine: 'llm', model: `${info.provider}:${info.model}`, warnings };
    } catch (e: any) {
      warnings.push(`LLM extraction failed (${e.message}). Fell back to the rule-based engine.`);
    }
  }
  const analysis = sanitizeAnalysis(extractWithRules(text, fallbackTitle));
  if (!analysis.requirements.some((r) => r.category === 'skill')) warnings.push('No known skills were detected. Please add requirements manually.');
  return { analysis, engine: 'rules', model: null, warnings };
}
