import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, Sparkles, Filter, GitCompareArrows, ArrowRight, Check, X, Minus, CalendarClock, Video, Phone, MapPin, Star, Pencil, CheckCircle2, Ban, Search, Users, Wand2, AlertTriangle } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, ScoreRing, Skeleton, SkeletonCards, Tabs, Avatar } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Field';
import { Modal, useConfirm, useToast } from '../../components/ui/Overlay';
import { AnimatedList, PageTransition, ShinyText } from '../../components/fx';
import { ActivityTimeline, CandidateMini, EngineBadge, PipelineBadge, PriorityBadge, ReqStatusBadge, SkillChips } from '../../components/shared';
import { InterviewModal } from './pipeline';
import { AccountSecurity } from '../CommonPages';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle, useMeta } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { cn, modeLabel, pluralize } from '../../lib/utils';
import type { Activity, CandidateCardData, Interview } from '../../lib/types';

// ---------------- AI Recruiter Assistant ----------------
interface AssistantResult {
  query: string;
  engine: 'llm' | 'rules';
  model: string | null;
  warning?: string;
  intent: 'search' | 'compare' | 'mandatory_check';
  chips: string[];
  answer: string;
  shortlist: { id: string; name: string; jdTitle: string } | null;
  results: { candidate: CandidateCardData; reasons: string[]; match: { score: number; rank: number | null; eligible: boolean; id: string } | null }[];
}

const EXAMPLES = [
  'Show candidates with both AWS and React practical experience',
  'Find candidates from Maharashtra with Python and Machine Learning skills',
  'Show candidates with at least two internships',
  'Find candidates with strong GitHub project evidence',
  'Compare the top five candidates',
  'Which candidates satisfy every mandatory JD requirement?',
  'Find candidates who have demonstrated Docker in their projects',
];

export function AssistantPage() {
  useDocumentTitle('AI recruiter assistant');
  const nav = useNavigate();
  const shortlists = useApi<{ shortlists: { id: string; name: string }[] }>('/recruiter/shortlists');
  const [scope, setScope] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<AssistantResult[]>([]);
  const [err, setErr] = useState('');
  const ask = async (text = q) => {
    if (text.trim().length < 3) return setErr('Ask a question about your candidates');
    setErr('');
    setBusy(true);
    try {
      const r = await api.post<AssistantResult>('/recruiter/assistant', { query: text, shortlistId: scope || null });
      setHistory((h) => [r, ...h].slice(0, 10));
      setQ('');
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <PageTransition>
      <PageHeader title="AI recruiter assistant" description="Ask in plain English. The assistant turns your question into filters you can see, then searches only the real candidate database — it never makes up candidates or facts." />
      <Card className="p-5">
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            ask();
          }}
          className="flex flex-col gap-3 md:flex-row"
        >
          <div className="relative flex-1">
            <Bot className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-brand-600" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Find candidates from Karnataka with Java and Spring Boot project experience" aria-label="Ask the assistant" className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-3 text-[15px] outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100" />
          </div>
          <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Search scope" className="h-12 rounded-xl border border-line bg-white px-3 text-[14px] md:w-64">
            <option value="">Whole candidate database</option>
            {shortlists.data?.shortlists.map((s) => (
              <option key={s.id} value={s.id}>
                Shortlist: {s.name}
              </option>
            ))}
          </select>
          <Button type="submit" size="lg" loading={busy} icon={<Send className="size-4" />}>
            Ask
          </Button>
        </form>
        {err && <p className="mt-2 text-[13px] text-miss-600">{err}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <button key={e} onClick={() => ask(e)} disabled={busy} className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] text-body transition-colors hover:border-brand-300 hover:text-brand-800 disabled:opacity-50">
              {e}
            </button>
          ))}
        </div>
      </Card>
      <div className="mt-6 space-y-5">
        {busy && (
          <Card className="flex items-center gap-3 p-5">
            <Sparkles className="size-5 animate-pulse text-brand-600" />
            <ShinyText className="text-[14.5px] font-medium text-brand-700">Interpreting your question and searching real profiles…</ShinyText>
          </Card>
        )}
        {!history.length && !busy && <EmptyState icon={<Wand2 />} title="Ask your first question" description="Try one of the examples above. Each answer shows exactly which filters were applied." />}
        <AnimatePresence initial={false}>
          {history.map((h, idx) => (
            <motion.div key={h.query + idx + h.results.length} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Card>
                <div className="border-b border-line p-5">
                  <p className="text-[13px] text-muted">You asked</p>
                  <p className="text-[16px] font-medium text-ink">“{h.query}”</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Filter className="size-4 text-muted" />
                    {h.chips.length ? h.chips.map((c) => <Badge key={c} tone="brand">{c}</Badge>) : <Badge>No specific filters detected — showing all</Badge>}
                    <EngineBadge engine={h.engine} model={h.model} />
                  </div>
                  {h.warning && (
                    <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-claim-600">
                      <AlertTriangle className="size-3.5" /> {h.warning}
                    </p>
                  )}
                  <p className="mt-3 flex items-start gap-2 text-[14.5px] text-ink">
                    <Bot className="mt-0.5 size-4 shrink-0 text-brand-600" /> {h.answer}
                  </p>
                  {h.intent === 'compare' && h.results.length >= 2 && (
                    <Button className="mt-3" icon={<GitCompareArrows className="size-4" />} onClick={() => nav(`/recruiter/compare?ids=${h.results.map((r) => r.candidate.id).join(',')}${h.shortlist ? `&shortlist=${h.shortlist.id}` : ''}`)}>
                      Open side-by-side comparison
                    </Button>
                  )}
                </div>
                <ul className="divide-y divide-line">
                  {h.results.slice(0, 25).map((r) => (
                    <li key={r.candidate.id} className="flex flex-col gap-3 p-5 md:flex-row md:items-start">
                      <div className="md:w-72">
                        <CandidateMini c={r.candidate} to={`/recruiter/candidates/${r.candidate.id}${r.match ? `?match=${r.match.id}` : ''}`} />
                      </div>
                      <ul className="flex-1 space-y-1">
                        {r.reasons.map((x) => (
                          <li key={x} className="flex gap-2 text-[13px] text-body">
                            <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" /> {x}
                          </li>
                        ))}
                      </ul>
                      {r.match && <ScoreRing value={r.match.score} size={48} stroke={4} />}
                    </li>
                  ))}
                  {h.results.length > 25 && <li className="p-4 text-center text-[13px] text-muted">+{h.results.length - 25} more — refine the question to narrow it down.</li>}
                </ul>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </PageTransition>
  );
}

// ---------------- Comparison ----------------
interface CompareRow {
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
interface CompareData {
  rows: CompareRow[];
  jobTitle?: string;
  reqMatrix: { id: string; label: string; priority: string; category: string; cells: { candidateId: string; status: string; satisfied: boolean; strength: number }[] }[];
}

export function ComparePage() {
  useDocumentTitle('Candidate comparison');
  const [params, setParams] = useSearchParams();
  const ids = (params.get('ids') || '').split(',').filter(Boolean);
  const shortlistId = params.get('shortlist') || '';
  const toast = useToast();
  const shortlists = useApi<{ shortlists: { id: string; name: string; jdTitle: string }[] }>('/recruiter/shortlists');
  const pool = useApi<{ ranked: { candidateId: string; rank: number; score: number; candidate: CandidateCardData }[] }>(shortlistId ? `/recruiter/shortlists/${shortlistId}` : null, [shortlistId]);
  const [data, setData] = useState<CompareData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [narr, setNarr] = useState<{ engine: 'llm' | 'rules'; model: string | null; text: string } | null>(null);
  const [narrBusy, setNarrBusy] = useState(false);
  const key = ids.join(',') + shortlistId;

  useEffect(() => {
    setNarr(null);
    if (ids.length < 2) return setData(null);
    setLoading(true);
    setError('');
    api
      .post<CompareData>('/recruiter/compare', { candidateIds: ids, shortlistId: shortlistId || null })
      .then(setData)
      .catch((e: ApiError) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setIds = (next: string[]) => {
    const p = new URLSearchParams(params);
    if (next.length) p.set('ids', next.join(','));
    else p.delete('ids');
    setParams(p, { replace: true });
  };
  const toggle = (id: string) => (ids.includes(id) ? setIds(ids.filter((x) => x !== id)) : ids.length >= 6 ? toast.info('Compare up to six candidates') : setIds([...ids, id]));
  const explain = async () => {
    setNarrBusy(true);
    try {
      setNarr(await api.post('/recruiter/compare/narrative', { candidateIds: ids, shortlistId: shortlistId || null }));
    } catch (e) {
      toast.error('Explanation failed', (e as ApiError).message);
    } finally {
      setNarrBusy(false);
    }
  };
  const rows = data?.rows || [];
  const metric = (label: string, get: (r: CompareRow) => ReactNode, best?: (r: CompareRow) => number) => {
    const max = best ? Math.max(...rows.map(best)) : null;
    return (
      <tr className="border-t border-line">
        <th scope="row" className="sticky left-0 z-10 w-44 bg-white px-4 py-3 text-left text-[13px] font-medium text-muted">
          {label}
        </th>
        {rows.map((r) => (
          <td key={r.candidateId} className={cn('px-4 py-3 align-top text-[13.5px] text-body', best && max !== null && best(r) === max && max > 0 && 'bg-brand-50/60 font-medium text-brand-900')}>
            {get(r)}
          </td>
        ))}
      </tr>
    );
  };

  return (
    <PageTransition>
      <PageHeader title="Candidate comparison" description="Pick a shortlist and two to six candidates. The AI explains strengths and limitations from stored evidence — the hiring decision stays with you." />
      <Card className="mb-5 p-5">
        <div className="grid gap-4 md:grid-cols-[320px_1fr]">
          <Select
            label="Shortlist (adds JD requirement comparison)"
            value={shortlistId}
            onChange={(e) => {
              const p = new URLSearchParams();
              if (e.target.value) p.set('shortlist', e.target.value);
              setParams(p, { replace: true });
            }}
            placeholder="No shortlist — profile comparison only"
            options={shortlists.data?.shortlists.map((s) => ({ value: s.id, label: s.name })) || []}
          />
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-ink">Candidates ({ids.length}/6 selected)</p>
            {shortlistId ? (
              pool.loading ? (
                <Skeleton className="h-10" />
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {pool.data?.ranked.map((e) => {
                    const on = ids.includes(e.candidateId);
                    return (
                      <button key={e.candidateId} aria-pressed={on} onClick={() => toggle(e.candidateId)} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px]', on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line text-body hover:border-brand-300')}>
                        {on && <Check className="size-3.5" />}#{e.rank} {e.candidate.fullName}
                      </button>
                    );
                  })}
                  {!pool.data?.ranked.length && <span className="text-[13px] text-muted">No eligible candidates in this shortlist.</span>}
                </div>
              )
            ) : (
              <p className="text-[13.5px] text-muted">
                Choose a shortlist, or select candidates from a{' '}
                <Link className="text-brand-700 underline" to="/recruiter/shortlists">
                  shortlist page
                </Link>{' '}
                or the{' '}
                <Link className="text-brand-700 underline" to="/recruiter/assistant">
                  assistant
                </Link>
                .
              </p>
            )}
          </div>
        </div>
      </Card>

      {ids.length < 2 ? (
        <EmptyState icon={<GitCompareArrows />} title="Select at least two candidates" description="Comparison covers education, skills, experience, projects, certifications, GitHub and portfolio evidence, JD requirements and missing skills." />
      ) : loading ? (
        <Skeleton className="h-96" />
      ) : error ? (
        <ErrorState message={error} />
      ) : data ? (
        <>
          <Card className="overflow-hidden">
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-10 w-44 bg-white" />
                    {rows.map((r) => (
                      <th key={r.candidateId} className="px-4 py-4 text-left align-top">
                        <div className="flex items-center gap-3">
                          <Avatar name={r.name} size={40} />
                          <div className="min-w-0">
                            <Link to={`/recruiter/candidates/${r.candidateId}`} className="block truncate text-[14.5px] font-semibold text-ink hover:text-brand-700">
                              {r.name}
                            </Link>
                            <span className="text-[12px] font-normal text-muted">{r.location}</span>
                          </div>
                          {r.score !== null && <ScoreRing value={r.score} size={44} stroke={4} />}
                        </div>
                        <button className="mt-2 text-[12px] font-normal text-muted hover:text-miss-600" onClick={() => toggle(r.candidateId)}>
                          Remove
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.jobTitle && metric('Mandatory JD requirements', (r) => r.mandatoryMet, (r) => Number(r.mandatoryMet?.split('/')[0] || 0))}
                  {data.jobTitle && metric('Preferred JD requirements', (r) => r.preferredMet, (r) => Number(r.preferredMet?.split('/')[0] || 0))}
                  {metric('Evidence quality', (r) => (
                    <>
                      <Badge tone={r.evidenceQuality.level === 'Strong' ? 'brand' : r.evidenceQuality.level === 'Moderate' ? 'info' : 'claim'}>{r.evidenceQuality.level}</Badge>
                      {data.jobTitle && <p className="mt-1 text-[12px] text-muted">{r.evidenceQuality.demonstrated} demonstrated · {r.evidenceQuality.claimedOnly} claimed only</p>}
                    </>
                  ))}
                  {metric('Education', (r) => r.education)}
                  {metric('Technical skills', (r) => <SkillChips skills={r.skills} max={10} />)}
                  {metric('Experience', (r) => `${r.experienceYears} yrs`, (r) => r.experienceYears)}
                  {metric('Internships', (r) => r.internships, (r) => r.internships)}
                  {metric('Projects', (r) => r.projects, (r) => r.projects)}
                  {metric('Certifications', (r) => r.certifications, (r) => r.certifications)}
                  {metric('GitHub evidence', (r) => `${pluralize(r.githubProjects, 'linked repo')} (not verified)`, (r) => r.githubProjects)}
                  {metric('Portfolio', (r) => (r.portfolio ? <Check className="size-4 text-brand-600" /> : <Minus className="size-4 text-muted" />))}
                  {metric('Missing skills', (r) => (r.missing.length ? <div className="flex flex-wrap gap-1">{r.missing.map((m) => <Badge key={m} tone="miss">{m}</Badge>)}</div> : data.jobTitle ? <span className="text-brand-700">None</span> : '—'))}
                  {metric('Strengths', (r) => (
                    <ul className="space-y-1">
                      {r.strengths.map((s) => (
                        <li key={s} className="flex gap-1.5 text-[12.5px]"><Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" />{s}</li>
                      ))}
                    </ul>
                  ))}
                  {metric('Limitations', (r) => (
                    <ul className="space-y-1">
                      {r.limitations.map((s) => (
                        <li key={s} className="flex gap-1.5 text-[12.5px]"><X className="mt-0.5 size-3.5 shrink-0 text-miss-600" />{s}</li>
                      ))}
                    </ul>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {data.reqMatrix.length > 0 && (
            <Card className="mt-5 overflow-hidden">
              <CardHeader title={`JD requirements — ${data.jobTitle}`} description="Status of each requirement for each candidate" />
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <tbody>
                    {data.reqMatrix.map((q) => (
                      <tr key={q.id} className="border-t border-line first:border-0">
                        <th scope="row" className="w-64 px-4 py-2.5 text-left text-[13px] font-medium text-ink">
                          {q.label} <PriorityBadge p={q.priority} />
                        </th>
                        {q.cells.map((c) => (
                          <td key={c.candidateId} className="px-4 py-2.5">
                            <ReqStatusBadge status={c.status} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          <Card className="mt-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-[16px] font-semibold"><Sparkles className="size-4 text-brand-600" /> AI explanation</h3>
                <p className="text-[13px] text-muted">Generated only from the data above. It assists your review; it does not decide.</p>
              </div>
              <Button variant="secondary" loading={narrBusy} onClick={explain} icon={<Wand2 className="size-4" />}>
                {narr ? 'Regenerate' : 'Explain strengths and limitations'}
              </Button>
            </div>
            {narr && (
              <div className="mt-4 rounded-xl bg-mist/60 p-4">
                <EngineBadge engine={narr.engine} model={narr.model} />
                <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-body">{narr.text}</p>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </PageTransition>
  );
}

// ---------------- Interviews ----------------
export function InterviewsPage() {
  useDocumentTitle('Interview management');
  const { data, loading, error, reload } = useApi<{ interviews: Interview[] }>('/recruiter/interviews');
  const [tab, setTab] = useState<'upcoming' | 'invited' | 'completed' | 'cancelled'>('upcoming');
  const [edit, setEdit] = useState<Interview | null>(null);
  const [feedback, setFeedback] = useState<Interview | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const groups = useMemo(() => {
    const all = data?.interviews || [];
    return { upcoming: all.filter((i) => i.status === 'scheduled'), invited: all.filter((i) => i.status === 'invited'), completed: all.filter((i) => i.status === 'completed'), cancelled: all.filter((i) => i.status === 'cancelled') };
  }, [data]);
  const setStatus = async (i: Interview, status: 'completed' | 'cancelled') => {
    if (!(await confirm({ title: status === 'completed' ? 'Mark interview as completed?' : 'Cancel this interview?', message: status === 'completed' ? `${i.candidateName}'s status becomes “Interview completed” and they are notified.` : `${i.candidateName} will be notified that the interview was cancelled.`, confirmLabel: status === 'completed' ? 'Mark completed' : 'Cancel interview', tone: status === 'cancelled' ? 'danger' : undefined }))) return;
    try {
      await api.patch(`/recruiter/interviews/${i.id}`, { status });
      toast.success(status === 'completed' ? 'Interview completed' : 'Interview cancelled');
      reload();
      if (status === 'completed') setFeedback({ ...i, status: 'completed' });
    } catch (e) {
      toast.error('Could not update', (e as ApiError).message);
    }
  };
  const list = groups[tab];
  return (
    <PageTransition>
      <PageHeader title="Interview management" description="Invitations, schedules, meeting links and internal feedback. Every change notifies the candidate and is kept in the activity history." />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ value: 'upcoming', label: 'Scheduled', count: groups.upcoming.length }, { value: 'invited', label: 'Awaiting schedule', count: groups.invited.length }, { value: 'completed', label: 'Completed', count: groups.completed.length }, { value: 'cancelled', label: 'Cancelled', count: groups.cancelled.length }]} />
      {loading && !data ? (
        <SkeletonCards count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !list.length ? (
        <EmptyState icon={<CalendarClock />} title="Nothing here" description={tab === 'upcoming' ? 'Invite a shortlisted candidate from a shortlist or candidate profile.' : undefined} action={tab === 'upcoming' ? <Button to="/recruiter/shortlists">Go to shortlists</Button> : undefined} />
      ) : (
        <AnimatedList className="space-y-3">
          {list.map((i) => (
            <Card key={i.id} className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
              <span className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-800">
                {i.date ? (
                  <>
                    <span className="text-[11px]">{new Date(i.date).toLocaleDateString('en-IN', { month: 'short' })}</span>
                    <span className="font-display text-[20px] font-semibold leading-none">{new Date(i.date).getDate()}</span>
                  </>
                ) : (
                  <CalendarClock className="size-5" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/recruiter/candidates/${i.candidateId}?match=${i.matchId}`} className="font-semibold text-ink hover:text-brand-700">
                    {i.candidateName}
                  </Link>
                  {i.pipelineStatus && <PipelineBadge status={i.pipelineStatus} />}
                </div>
                <p className="text-[13px] text-muted">{i.jobTitle}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-body">
                  <span className="inline-flex items-center gap-1">{i.mode === 'video' ? <Video className="size-3.5" /> : i.mode === 'phone' ? <Phone className="size-3.5" /> : <MapPin className="size-3.5" />}{modeLabel(i.mode)}</span>
                  {i.date && <span>{i.time} · {i.durationMin} min</span>}
                  {i.meetingLink && <a href={i.meetingLink} target="_blank" rel="noreferrer" className="text-brand-700 underline">Meeting link</a>}
                  {i.location && <span>{i.location}</span>}
                </p>
                {i.feedback && <p className="mt-2 rounded-lg bg-mist/70 px-3 py-2 text-[13px] text-body">Feedback: {i.feedback} {i.rating ? `· ${i.rating}/5` : ''}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {(i.status === 'invited' || i.status === 'scheduled') && (
                  <>
                    <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setEdit(i)}>
                      {i.status === 'invited' ? 'Schedule' : 'Reschedule'}
                    </Button>
                    <Button size="sm" icon={<CheckCircle2 className="size-3.5" />} onClick={() => setStatus(i, 'completed')}>
                      Mark completed
                    </Button>
                    <Button size="sm" variant="ghost" icon={<Ban className="size-3.5" />} onClick={() => setStatus(i, 'cancelled')}>
                      Cancel
                    </Button>
                  </>
                )}
                {i.status === 'completed' && (
                  <Button size="sm" variant="secondary" icon={<Star className="size-3.5" />} onClick={() => setFeedback(i)}>
                    {i.feedback ? 'Edit feedback' : 'Add feedback'}
                  </Button>
                )}
                <Button size="sm" variant="ghost" to={`/recruiter/candidates/${i.candidateId}?match=${i.matchId}`}>
                  Decide <ArrowRight className="size-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </AnimatedList>
      )}
      <InterviewModal open={!!edit} onClose={() => setEdit(null)} candidateName={edit?.candidateName || ''} existing={edit} onSaved={reload} />
      <FeedbackModal interview={feedback} onClose={() => setFeedback(null)} onSaved={reload} />
    </PageTransition>
  );
}

function FeedbackModal({ interview, onClose, onSaved }: { interview: Interview | null; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState('');
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    setText(interview?.feedback || '');
    setRating(interview?.rating || 0);
  }, [interview]);
  const save = async () => {
    if (!interview) return;
    setBusy(true);
    try {
      await api.patch(`/recruiter/interviews/${interview.id}`, { feedback: text, rating: rating || null });
      toast.success('Feedback saved', 'Internal only — not shared with the candidate.');
      onSaved();
      onClose();
    } catch (e) {
      toast.error('Could not save', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!interview} onClose={onClose} title={`Interview feedback — ${interview?.candidateName || ''}`} description="Internal feedback is never shown to the candidate." footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={save}>Save feedback</Button></>}>
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-ink">Rating</p>
          <div className="flex gap-1" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)} className="rounded p-1">
                <Star className={cn('size-6', n <= rating ? 'fill-brand-500 text-brand-500' : 'text-line')} />
              </button>
            ))}
          </div>
        </div>
        <Textarea label="Feedback" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Technical depth, communication, evidence confirmed in interview…" />
      </div>
    </Modal>
  );
}

// ---------------- Activity / profile / settings ----------------
export function ActivityPage() {
  useDocumentTitle('Activity history');
  const { data, loading, error, reload } = useApi<{ activities: Activity[] }>('/recruiter/activities');
  const [q, setQ] = useState('');
  const items = (data?.activities || []).filter((a) => !q || a.message.toLowerCase().includes(q.toLowerCase()));
  return (
    <PageTransition>
      <PageHeader title="Activity history" description="Every JD upload, analysis, shortlist, status change, interview and message — in order." />
      <Card className="p-5">
        <Input icon={<Search />} placeholder="Filter activity…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter activity" wrapperClass="mb-5 max-w-sm" />
        {loading && !data ? <Skeleton className="h-64" /> : error ? <ErrorState message={error} onRetry={reload} /> : <ActivityTimeline items={items} empty="No activity matches." />}
      </Card>
    </PageTransition>
  );
}

export function RecruiterProfile() {
  useDocumentTitle('Recruiter profile');
  const meta = useMeta();
  const { refresh } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<{ profile: { fullName: string; email: string; company: string; designation: string; phone: string; city: string; state: string; website: string; linkedinUrl: string; industry: string; about: string } }>('/recruiter/profile');
  const [f, setF] = useState<NonNullable<typeof data>['profile'] | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setF(data.profile);
  }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !f) return <Skeleton className="h-96" />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.fullName.trim().length < 2) er.fullName = 'Name is required';
    if (f.company.trim().length < 2) er.company = 'Company is required';
    if (f.website && !/^https?:\/\//.test(f.website)) er.website = 'Enter a full URL starting with https://';
    if (f.phone && !/^\+?[0-9 -]{7,15}$/.test(f.phone)) er.phone = 'Enter a valid phone number';
    if (f.linkedinUrl && !/^https?:\/\/([a-z]+\.)?linkedin\.com\//i.test(f.linkedinUrl)) er.linkedinUrl = 'Enter your LinkedIn profile URL, e.g. https://www.linkedin.com/in/your-name';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await api.put('/recruiter/profile', f);
      toast.success('Profile saved', 'Candidates you shortlist can now see these details.');
      refresh();
    } catch (err) {
      const e2 = err as ApiError;
      setErrors(e2.fields || {});
      toast.error('Could not save', e2.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <PageTransition>
      <PageHeader title="Recruiter profile" description="Candidates you shortlist see these details, your contact links and the job description on their application page." />
      <Card>
        <form onSubmit={save} noValidate className="grid gap-4 p-6 sm:grid-cols-2">
          <Input label="Full name" required value={f.fullName} onChange={set('fullName')} error={errors.fullName} />
          <Input label="Email" value={f.email} disabled />
          <Input label="Company" required value={f.company} onChange={set('company')} error={errors.company} />
          <Input label="Designation" value={f.designation} onChange={set('designation')} />
          <Input label="Phone" value={f.phone} onChange={set('phone')} error={errors.phone} />
          <Input label="Company website" value={f.website} onChange={set('website')} error={errors.website} placeholder="https://" />
          <Input label="City" value={f.city} onChange={set('city')} list="tl-rcities" />
          <datalist id="tl-rcities">{meta?.cities.map((c) => <option key={c} value={c} />)}</datalist>
          <Select label="State" value={f.state} onChange={set('state')} placeholder="Select state" options={meta?.states || []} />
          <Input label="LinkedIn profile" value={f.linkedinUrl || ''} onChange={set('linkedinUrl')} error={errors.linkedinUrl} placeholder="https://www.linkedin.com/in/…" />
          <Input label="Industry" value={f.industry || ''} onChange={set('industry')} error={errors.industry} placeholder="e.g. Fintech, SaaS, IT services" />
          <div className="sm:col-span-2">
            <Textarea label="About you and the company" rows={4} maxLength={2000} value={f.about || ''} onChange={set('about')} error={errors.about} hint="What the team builds, how you hire, what candidates can expect. Shown to shortlisted candidates." />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy}>
              Save profile
            </Button>
          </div>
        </form>
      </Card>
    </PageTransition>
  );
}

export function RecruiterSettings() {
  useDocumentTitle('Settings');
  const meta = useMeta();
  return (
    <PageTransition>
      <PageHeader title="Settings" description="Security, data and the AI engine this server uses." />
      <Card className="mb-6 p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Sparkles className="size-4 text-brand-600" /> AI engine
        </h2>
        <p className="mt-2 text-[14px] text-body">
          {meta?.llm.available ? (
            <>JD extraction, assistant interpretation and comparison explanations use <b>{meta.llm.provider}</b> ({meta.llm.model}). Matching and evidence scoring are always deterministic and traceable.</>
          ) : (
            <>No LLM is configured, so the clearly-labelled rule-based engine is used. Set <code className="rounded bg-mist px-1">LLM_PROVIDER</code> and an API key in <code className="rounded bg-mist px-1">server/.env</code> to enable it.</>
          )}
        </p>
        <p className="mt-2 flex items-center gap-2 text-[13px] text-muted">
          <Users className="size-4" /> Protected characteristics (gender, age, religion, caste) are never part of the matching input.
        </p>
      </Card>
      <AccountSecurity />
    </PageTransition>
  );
}
