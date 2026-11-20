/**
 * Evidence-grounded matching engine.
 *
 * Pipeline (per JD):
 *  1. Requirements come from the (recruiter-reviewed) JD analysis.
 *  2. Every candidate is evaluated requirement-by-requirement with traceable evidence.
 *  3. Mandatory eligibility gate: a candidate must satisfy EVERY mandatory requirement.
 *  4. Only eligible candidates are scored & ranked; similarity can never compensate for
 *     an unmet mandatory requirement.
 *  5. Up to `limit` (20) candidates are returned — fewer if fewer are eligible.
 *
 * Fairness: the CandidateBundle type carries no gender, date of birth or other protected
 * characteristics, so they cannot influence ranking.
 */
import { collectSkillEvidence, detectHiddenSkills, experienceSummary, isDemonstrated, relatedEvidence } from './evidence.js';
import { similarityScores } from './semantic.js';
import { degreeLevel, EDU_LEVELS, fieldMatches, CITY_STATE } from './taxonomy.js';
import type { CandidateBundle, Evidence, JDAnalysis, MatchResult, Requirement, RequirementResult } from './types.js';

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function evaluateRequirement(c: CandidateBundle, r: Requirement): RequirementResult {
  const base = { requirementId: r.id, label: r.label, category: r.category, priority: r.priority };
  switch (r.category) {
    case 'skill': {
      const skill = r.skill || r.label;
      const ev = collectSkillEvidence(c, skill, r.label);
      const demo = ev.filter(isDemonstrated);
      const claim = ev.find((e) => e.sourceType === 'skill') || ev.find((e) => e.sourceType === 'resume');
      const course = ev.find((e) => e.sourceType === 'education');
      if (demo.length) {
        const best = Math.max(...demo.map((e) => e.strength));
        const strength = Math.min(1, best + 0.05 * (demo.length - 1));
        const kinds = [...new Set(demo.map((e) => e.evidenceType.toLowerCase()))].join(', ');
        const inferredNote = claim ? '' : ' Not listed in the Skills section — demonstrated skill inferred from experience.';
        return {
          ...base,
          status: 'demonstrated',
          satisfied: true,
          strength,
          explanation: `${skill} is demonstrated in ${demo.length} source${demo.length > 1 ? 's' : ''} (${kinds}).${inferredNote}`,
          evidence: ev.sort((a, b) => b.strength - a.strength),
        };
      }
      if (claim) {
        return {
          ...base,
          status: 'claimed',
          satisfied: true,
          strength: course ? 0.55 : 0.5,
          explanation: `${skill} ${claim.sourceType === 'resume' ? 'is mentioned in the uploaded resume' : 'is listed as a skill'}${course ? ' and appears in coursework' : ''}, but no project, internship or certification on the profile demonstrates it. Treat as a claim to verify in interview.`,
          evidence: ev,
        };
      }
      const rel = relatedEvidence(c, skill, r.label);
      if (rel.length || course) {
        return {
          ...base,
          status: 'related',
          satisfied: false,
          strength: course ? 0.35 : 0.3,
          explanation: `No direct evidence of ${skill}. ${rel.length ? `Related experience: ${rel.map((e) => e.skill).join(', ')}.` : ''}${course ? ' Mentioned only in coursework.' : ''}`.trim(),
          evidence: [...(course ? [course] : []), ...rel],
        };
      }
      return { ...base, status: 'unmet', satisfied: false, strength: 0, explanation: `No evidence of ${skill} found anywhere in the profile.`, evidence: [] };
    }

    case 'education': {
      const need = EDU_LEVELS[r.minLevel || 'bachelor'];
      let best: { lvl: number; e: CandidateBundle['education'][number]; field: string | null } | null = null;
      for (const e of c.education) {
        const lvl = EDU_LEVELS[degreeLevel(e.degree)];
        const field = r.fields?.length ? fieldMatches(`${e.degree} ${e.specialization || ''}`, r.fields) : null;
        const cand = { lvl, e, field };
        const fit = (l: number, f: string | null) => Number(l >= need) * 2 + Number(!!f || !r.fields?.length);
        const better = !best || fit(lvl, field) > fit(best.lvl, best.field) || (fit(lvl, field) === fit(best.lvl, best.field) && lvl > best.lvl);
        if (better) best = cand;
      }
      if (!best) return { ...base, status: 'unmet', satisfied: false, strength: 0, explanation: 'No education details in profile.', evidence: [] };
      const levelOk = best.lvl >= need;
      const fieldOk = !r.fields?.length || !!best.field;
      const ev: Evidence = {
        requirement: r.label,
        sourceType: 'education',
        sourceId: best.e.id,
        sourceTitle: `${best.e.degree}${best.e.specialization ? ' — ' + best.e.specialization : ''}`,
        excerpt: `${best.e.institution}${best.e.graduationYear ? `, ${best.e.graduationYear}` : ''}${best.e.score ? ` · ${best.e.score}` : ''}`,
        evidenceType: 'Profile Data',
        strength: levelOk && fieldOk ? 1 : levelOk ? 0.5 : 0.2,
        inferred: false,
        linkStatus: 'no_link',
      };
      return {
        ...base,
        status: levelOk && fieldOk ? 'met' : levelOk ? 'partial' : 'unmet',
        satisfied: levelOk && fieldOk,
        strength: ev.strength,
        explanation: levelOk && fieldOk ? `Holds ${best.e.degree}${best.field ? ` (${best.field})` : ''}, meeting the requirement.` : levelOk ? `Degree level is sufficient but the field (${best.e.specialization || best.e.degree}) does not match ${r.fields?.join(' / ')}.` : `Highest qualification (${best.e.degree}) is below the required level.`,
        evidence: [ev],
      };
    }

    case 'experience': {
      const x = experienceSummary(c);
      const yearsOk = x.years >= (r.minYears || 0);
      const internOk = !r.minInternships || x.internshipCount >= r.minInternships;
      const ok = yearsOk && internOk;
      const parts = [`${x.years} yr professional-equivalent experience`, `${x.internshipCount} internship${x.internshipCount === 1 ? '' : 's'} (${x.internshipMonths} months)`];
      const strength = ok ? 1 : r.minYears ? Math.min(0.9, x.years / r.minYears) * (internOk ? 1 : 0.6) : internOk ? 1 : x.internshipCount / (r.minInternships || 1);
      return {
        ...base,
        status: ok ? 'met' : strength > 0.4 ? 'partial' : 'unmet',
        satisfied: ok,
        strength: round(strength, 2),
        explanation: `${parts.join('; ')}. Requirement: ${r.label}. Internships count at half weight towards years of experience.`,
        evidence: c.internships.map((i) => ({
          requirement: r.label,
          sourceType: 'internship' as const,
          sourceId: i.id,
          sourceTitle: `${i.role} · ${i.organization}`,
          excerpt: `${i.kind} · ${i.startDate || '?'} → ${i.endDate || 'present'}`,
          evidenceType: (i.kind === 'internship' ? 'Internship Experience' : 'Work Experience') as Evidence['evidenceType'],
          strength: 1,
          inferred: false,
          linkStatus: 'no_link' as const,
        })),
      };
    }

    case 'location': {
      const modes = r.workModes || [];
      const reasons: string[] = [];
      let ok = false;
      if (modes.includes('remote')) {
        ok = true;
        reasons.push('Role allows remote work');
      }
      const cities = (r.cities || []).map((s) => s.toLowerCase());
      const states = new Set([...(r.states || []), ...(r.cities || []).map((ct) => CITY_STATE[ct]).filter(Boolean)].map((s) => s.toLowerCase()));
      const anyPlace = cities.length === 0 && states.size === 0;
      if (anyPlace) ok = true;
      if (c.city && cities.includes(c.city.toLowerCase())) (ok = true), reasons.push(`Based in ${c.city}`);
      else if (c.state && states.has(c.state.toLowerCase())) (ok = true), reasons.push(`Based in ${c.state}`);
      const pc = c.preferences.preferredCities.find((p) => cities.includes(p.toLowerCase()));
      const ps = c.preferences.preferredStates.find((p) => states.has(p.toLowerCase()));
      if (pc || ps) (ok = true), reasons.push(`Prefers working in ${pc || ps}`);
      if (!ok && c.preferences.openToRelocate) (ok = true), reasons.push('Open to relocation');
      if (modes.length && c.preferences.workModes.length && !modes.some((m) => c.preferences.workModes.includes(m))) {
        reasons.push(`Preferred work mode (${c.preferences.workModes.join('/')}) differs from the role`);
      }
      return {
        ...base,
        status: ok ? 'met' : 'unmet',
        satisfied: ok,
        strength: ok ? (reasons.some((x) => x.startsWith('Based')) ? 1 : 0.8) : 0,
        explanation: ok ? reasons.join('; ') + '.' : `Located in ${c.city || '—'}, ${c.state || '—'} and not open to relocation to ${r.label}.`,
        evidence: [
          {
            requirement: r.label,
            sourceType: 'preferences',
            sourceTitle: 'Location & preferences',
            excerpt: `Current: ${c.city || '—'}, ${c.state || '—'} · Preferred: ${[...c.preferences.preferredCities, ...c.preferences.preferredStates].join(', ') || '—'} · Relocate: ${c.preferences.openToRelocate ? 'yes' : 'no'}`,
            evidenceType: 'Profile Data',
            strength: 1,
            inferred: false,
            linkStatus: 'no_link',
          },
        ],
      };
    }

    case 'certification': {
      const kws = (r.keywords?.length ? r.keywords : [r.label]).map((k) => k.toLowerCase());
      const hits = c.certifications.filter((ct) => {
        const n = `${ct.name} ${ct.issuer}`.toLowerCase();
        return kws.some((k) => n.includes(k) || k.split(/\s+/).filter((w) => w.length > 2).every((w) => n.includes(w)));
      });
      return {
        ...base,
        status: hits.length ? 'met' : 'unmet',
        satisfied: hits.length > 0,
        strength: hits.length ? 1 : 0,
        explanation: hits.length ? `Holds ${hits.map((h) => h.name).join(', ')}. Credential links are not auto-verified.` : 'No matching certification listed.',
        evidence: hits.map((h) => ({
          requirement: r.label,
          sourceType: 'certification' as const,
          sourceId: h.id,
          sourceTitle: h.name,
          excerpt: `Issued by ${h.issuer}${h.credentialId ? ` · Credential ${h.credentialId}` : ''}`,
          evidenceType: 'Certification' as const,
          strength: 1,
          inferred: false,
          linkUrl: h.verificationUrl,
          linkStatus: h.verificationUrl ? ('not_verified' as const) : ('no_link' as const),
        })),
      };
    }

    case 'employment': {
      const want = r.label.toLowerCase();
      const types = c.preferences.jobTypes.map((t) => t.toLowerCase());
      const ok = !types.length || types.some((t) => want.includes(t) || t.includes(want));
      return { ...base, status: ok ? 'met' : 'partial', satisfied: ok, strength: ok ? 1 : 0.4, explanation: ok ? 'Open to this employment type.' : `Candidate prefers ${c.preferences.jobTypes.join(', ')}.`, evidence: [] };
    }

    default:
      return { ...base, status: 'review', satisfied: false, strength: 0, explanation: 'Qualitative requirement — needs recruiter review. Not used for eligibility or scoring.', evidence: [] };
  }
}

const WEIGHTS = { mandatory: 55, preferred: 20, optional: 5, depth: 10, semantic: 10 };

export function scoreCandidate(c: CandidateBundle, analysis: JDAnalysis, semantic: number): MatchResult {
  const reqs = analysis.requirements;
  const results = reqs.map((r) => evaluateRequirement(c, r));
  const scored = results.filter((r) => r.status !== 'review');
  const group = (p: string) => scored.filter((r) => r.priority === p);
  const avg = (xs: RequirementResult[]) => (xs.length ? xs.reduce((s, r) => s + r.strength, 0) / xs.length : null);

  const mand = group('mandatory');
  const missingMandatory = mand.filter((r) => !r.satisfied).map((r) => r.label);
  const eligible = missingMandatory.length === 0;

  const skillResults = results.filter((r) => r.category === 'skill');
  const demonstratedSources = new Set(skillResults.flatMap((r) => r.evidence.filter(isDemonstrated).map((e) => e.sourceId)));
  const linkedSources = new Set(skillResults.flatMap((r) => r.evidence.filter((e) => isDemonstrated(e) && e.linkUrl).map((e) => e.sourceId)));
  const depth = Math.min(1, demonstratedSources.size / 4) * 0.75 + Math.min(1, linkedSources.size / 2) * 0.25;

  const parts = [
    { key: 'mandatory', label: 'Mandatory requirements', weight: WEIGHTS.mandatory, value: avg(mand) },
    { key: 'preferred', label: 'Preferred requirements', weight: WEIGHTS.preferred, value: avg(group('preferred')) },
    { key: 'optional', label: 'Optional requirements', weight: WEIGHTS.optional, value: avg(group('optional')) },
    { key: 'depth', label: 'Evidence depth', weight: WEIGHTS.depth, value: depth },
    { key: 'semantic', label: 'Profile–JD similarity', weight: WEIGHTS.semantic, value: semantic },
  ];
  const active = parts.filter((p) => p.value !== null);
  const totalW = active.reduce((s, p) => s + p.weight, 0);
  const breakdown = active.map((p) => {
    const weight = round((p.weight / totalW) * 100, 1);
    return { key: p.key, label: p.label, weight, value: round(p.value as number, 3), points: round(weight * (p.value as number), 1) };
  });
  const score = round(breakdown.reduce((s, b) => s + b.points, 0), 1);

  const hiddenSkills = detectHiddenSkills(c);
  return {
    candidateId: c.id,
    eligible,
    score,
    breakdown,
    requirements: results,
    missingMandatory,
    hiddenSkills,
    explanation: explain(c, results, eligible, missingMandatory, hiddenSkills.length),
  };
}

function explain(c: CandidateBundle, results: RequirementResult[], eligible: boolean, missing: string[], hiddenCount: number): string {
  const mand = results.filter((r) => r.priority === 'mandatory' && r.status !== 'review');
  const pref = results.filter((r) => r.priority === 'preferred' && r.status !== 'review');
  const demo = mand.filter((r) => r.status === 'demonstrated');
  const claimed = mand.filter((r) => r.status === 'claimed');
  const s: string[] = [];
  if (eligible) {
    s.push(`${c.fullName} meets all ${mand.length} mandatory requirement${mand.length === 1 ? '' : 's'}.`);
  } else {
    s.push(`${c.fullName} does not meet ${missing.length} mandatory requirement${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`);
  }
  if (demo.length) s.push(`${demo.length} mandatory skill${demo.length === 1 ? ' is' : 's are'} backed by project/internship/certification evidence (${demo.map((d) => d.label).join(', ')}).`);
  if (claimed.length) s.push(`${claimed.map((d) => d.label).join(', ')} ${claimed.length === 1 ? 'is' : 'are'} claimed but not demonstrated — verify in interview.`);
  if (pref.length) s.push(`Satisfies ${pref.filter((p) => p.satisfied).length} of ${pref.length} preferred requirements.`);
  const strongest = results
    .filter((r) => r.category === 'skill' && r.status === 'demonstrated')
    .sort((a, b) => b.evidence.filter(isDemonstrated).length - a.evidence.filter(isDemonstrated).length)[0];
  if (strongest) {
    const e = strongest.evidence.find(isDemonstrated)!;
    s.push(`Strongest evidence: ${strongest.label} via ${e.evidenceType.toLowerCase()} "${e.sourceTitle}".`);
  }
  if (hiddenCount) s.push(`${hiddenCount} additional skill${hiddenCount === 1 ? '' : 's'} inferred from experience (AI-inferred, not candidate-confirmed).`);
  return s.join(' ');
}

export function profileText(c: CandidateBundle): string {
  return [
    c.headline,
    c.summary,
    c.skills.map((s) => s.name).join(' '),
    ...c.projects.map((p) => `${p.title} ${p.description} ${p.technologies.join(' ')}`),
    ...c.internships.map((i) => `${i.role} ${i.responsibilities || ''} ${i.achievements || ''} ${i.technologies.join(' ')}`),
    ...c.certifications.map((x) => x.name),
    ...c.education.map((e) => `${e.degree} ${e.specialization || ''} ${e.coursework || ''}`),
    (c.resumeText || '').slice(0, 20000),
  ]
    .filter(Boolean)
    .join('\n');
}

export interface MatchRun {
  ranked: MatchResult[];
  nearMisses: MatchResult[];
  totalScreened: number;
  eligibleCount: number;
}

export function matchCandidates(analysis: JDAnalysis, jdText: string, candidates: CandidateBundle[], limit = 20): MatchRun {
  const query = `${analysis.jobTitle}\n${analysis.requirements.map((r) => r.label).join(' ')}\n${analysis.responsibilities.join(' ')}\n${jdText}`;
  const sims = similarityScores(query, candidates.map((c) => ({ id: c.id, text: profileText(c) })));
  const maxSim = Math.max(0.0001, ...sims.values());
  const all = candidates.map((c) => scoreCandidate(c, analysis, (sims.get(c.id) || 0) / maxSim));
  const eligible = all.filter((m) => m.eligible).sort((a, b) => b.score - a.score);
  const nearMisses = all
    .filter((m) => !m.eligible)
    .sort((a, b) => a.missingMandatory.length - b.missingMandatory.length || b.score - a.score)
    .slice(0, 10);
  return { ranked: eligible.slice(0, limit), nearMisses, totalScreened: candidates.length, eligibleCount: eligible.length };
}
