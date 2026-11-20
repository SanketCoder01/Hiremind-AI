import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractWithRules } from '../src/ai/jdRules.js';
import { sanitizeAnalysis } from '../src/ai/jdAnalyzer.js';
import { matchCandidates, evaluateRequirement } from '../src/ai/matchingEngine.js';
import { detectHiddenSkills } from '../src/ai/evidence.js';
import { parseQueryRules, applyFilters } from '../src/ai/assistant.js';
import { detectSkillsInText, canonicalSkill } from '../src/ai/taxonomy.js';
import type { CandidateBundle, JDAnalysis } from '../src/ai/types.js';

const base = (over: Partial<CandidateBundle>): CandidateBundle => ({
  id: over.id || 'c',
  fullName: over.fullName || 'Test Candidate',
  city: 'Pune',
  state: 'Maharashtra',
  skills: [],
  education: [{ id: 'e', degree: 'B.Tech', specialization: 'Computer Science', institution: 'X', graduationYear: 2025 }],
  projects: [],
  internships: [],
  certifications: [],
  preferences: { preferredStates: [], preferredCities: [], workModes: [], jobTypes: [], openToRelocate: false },
  ...over,
});
const skill = (name: string) => ({ id: name, name, category: 'x', proficiency: 'advanced', years: 1 });

test('taxonomy: aliases normalise and ambiguous words are not detected in prose', () => {
  assert.equal(canonicalSkill('reactjs'), 'React');
  assert.equal(canonicalSkill('Node'), 'Node.js');
  const hits = detectSkillsInText('I want to go and express interest; built with Node.js and React.').map((h) => h.skill);
  assert.ok(hits.includes('Node.js') && hits.includes('React'));
  assert.ok(!hits.includes('Go') && !hits.includes('Express.js'));
  assert.ok(!detectSkillsInText('Strong JavaScript').some((h) => h.skill === 'Java'));
});

test('JD rules: separates mandatory and preferred requirements', () => {
  const a = extractWithRules(`Job Title: Backend Dev\nLocation: Pune (Hybrid)\nRequirements\n- Python\n- SQL\nNice to have\n- Docker\n- AWS`);
  const pri = Object.fromEntries(a.requirements.filter((r) => r.category === 'skill').map((r) => [r.skill, r.priority]));
  assert.equal(a.jobTitle, 'Backend Dev');
  assert.equal(pri.Python, 'mandatory');
  assert.equal(pri.Docker, 'preferred');
  assert.ok(a.requirements.some((r) => r.category === 'location' && r.cities?.includes('Pune')));
});

test('hidden skill: Docker demonstrated in a project but not listed is detected and labelled', () => {
  const c = base({
    skills: [skill('Node.js')],
    projects: [{ id: 'p1', title: 'API', description: 'Containerized the backend application using Docker and deployed it.', technologies: ['Node.js'], skillsDemonstrated: [], githubUrl: 'https://example.com/r' }],
  });
  const hidden = detectHiddenSkills(c);
  const d = hidden.find((h) => h.skill === 'Docker');
  assert.ok(d, 'Docker should be inferred');
  assert.equal(d!.sourceTitle, 'API');
  assert.match(d!.verificationStatus, /AI-inferred/);
  assert.ok(!hidden.some((h) => h.skill === 'Node.js'), 'explicitly listed skills are not "hidden"');
});

test('claims vs evidence: a listed skill without evidence is "claimed", a project makes it "demonstrated"', () => {
  const req = { id: 'r', category: 'skill' as const, priority: 'mandatory' as const, label: 'AWS', skill: 'AWS' };
  const claimed = evaluateRequirement(base({ skills: [skill('AWS')] }), req);
  assert.equal(claimed.status, 'claimed');
  assert.ok(claimed.strength < 0.6);
  const shown = evaluateRequirement(
    base({ projects: [{ id: 'p', title: 'Deploy', description: 'Deployed the app on AWS EC2.', technologies: [], skillsDemonstrated: [] }] }),
    req
  );
  assert.equal(shown.status, 'demonstrated');
  assert.equal(shown.evidence[0].linkStatus, 'no_link');
});

test('external links are never treated as verified', () => {
  const r = evaluateRequirement(
    base({ projects: [{ id: 'p', title: 'Shop', description: 'Developed reusable React components.', technologies: ['React'], skillsDemonstrated: [], githubUrl: 'https://example.com/x' }] }),
    { id: 'r', category: 'skill', priority: 'mandatory', label: 'React', skill: 'React' }
  );
  assert.equal(r.evidence[0].linkStatus, 'not_verified');
});

test('mandatory gate: high similarity cannot compensate; fewer than 20 returned when few are eligible', () => {
  const analysis: JDAnalysis = sanitizeAnalysis({
    jobTitle: 'Dev',
    requirements: [
      { category: 'skill', priority: 'mandatory', label: 'React', skill: 'React' },
      { category: 'skill', priority: 'mandatory', label: 'AWS', skill: 'AWS' },
    ],
  });
  const strong = base({
    id: 'strong',
    projects: [{ id: 'p', title: 'App', description: 'Built React UI deployed on AWS.', technologies: ['React', 'AWS'], skillsDemonstrated: [] }],
  });
  // Keyword-stuffed profile that lacks AWS entirely
  const stuffed = base({ id: 'stuffed', summary: 'React React React developer dev app ui', skills: [skill('React')] });
  const many = Array.from({ length: 30 }, (_, i) => base({ id: 'n' + i }));
  const run = matchCandidates(analysis, 'React AWS developer app', [strong, stuffed, ...many]);
  assert.equal(run.eligibleCount, 1);
  assert.equal(run.ranked.length, 1);
  assert.equal(run.ranked[0].candidateId, 'strong');
  assert.ok(run.nearMisses.find((m) => m.candidateId === 'stuffed')!.missingMandatory.includes('AWS'));
});

test('protected characteristics are not part of the matching input type', () => {
  const c = base({}) as any;
  assert.equal(c.gender, undefined);
  assert.equal(c.dateOfBirth, undefined);
});

test('assistant: parses natural language into filters and applies them to real data only', () => {
  const f = parseQueryRules('Find candidates from Maharashtra with Python and Machine Learning skills');
  assert.deepEqual(f.states, ['Maharashtra']);
  assert.ok(f.skills.includes('Python') && f.skills.includes('Machine Learning'));
  const f2 = parseQueryRules('Show candidates with at least two internships');
  assert.equal(f2.minInternships, 2);
  const f3 = parseQueryRules('Find candidates who have demonstrated Docker in their projects');
  assert.equal(f3.requireEvidence, true);
  assert.equal(f3.evidenceSource, 'project');
  assert.equal(parseQueryRules('Compare the top five candidates').compareTop, 5);
  assert.equal(parseQueryRules('Which candidates satisfy every mandatory JD requirement?').intent, 'mandatory_check');

  const docker = base({ id: 'd', projects: [{ id: 'p', title: 'X', description: 'Containerized the API using Docker.', technologies: [], skillsDemonstrated: [] }] });
  const claimOnly = base({ id: 'k', skills: [skill('Docker')] });
  const hits = applyFilters([docker, claimOnly], f3);
  assert.deepEqual(hits.map((h) => h.candidateId), ['d']);
});
