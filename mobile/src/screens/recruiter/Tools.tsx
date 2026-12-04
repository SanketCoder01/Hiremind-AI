import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, Sparkles, GitCompare, Calendar, CheckCircle2, XCircle, Activity as ActivityIcon, Building2, Settings, Bell, User, Briefcase, ListChecks, ChevronRight, Check, Wand2, Star } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, useBadges } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { emitRefresh, useNav, useRefreshOn, type Params } from '../../lib/nav';
import { cn, timeAgo } from '../../lib/utils';
import { haptic } from '../../lib/env';
import type { Activity, CandidateCardData, Interview } from '../../lib/types';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Group, ListRow, Pill, Reveal, Section, Skeleton, SkeletonList } from '../../ui/core';
import { Input, Select, Textarea } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { useConfirm, useToast } from '../../ui/Sheet';
import { InterviewCard } from '../candidate/Home';
import { CandidateRow } from './Candidates';
import { InterviewSheet } from './Shortlists';

// ---------------------------------------------------------------- Interviews
type RInterview = Interview & { candidateName: string; jobTitle: string; shortlistId: string; feedback?: string | null; rating?: number | null };
export function RecruiterInterviews() {
  const nav = useNav();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<{ interviews: RInterview[] }>('/recruiter/interviews');
  useRefreshOn('pipeline', reload);
  const [f, setF] = useState<'upcoming' | 'invited' | 'done'>('upcoming');
  const [edit, setEdit] = useState<RInterview | null>(null);
  const all = data?.interviews || [];
  const list = all.filter((i) => (f === 'upcoming' ? i.status === 'scheduled' : f === 'invited' ? i.status === 'invited' : i.status === 'completed' || i.status === 'cancelled'));
  const setStatus = async (i: RInterview, status: 'completed' | 'cancelled') => {
    if (!(await confirm({ title: status === 'completed' ? 'Mark interview as completed?' : 'Cancel this interview?', text: `${i.candidateName} will be notified.`, confirm: status === 'completed' ? 'Mark completed' : 'Cancel interview', danger: status === 'cancelled' }))) return;
    try {
      await api.patch(`/recruiter/interviews/${i.id}`, { status });
      toast.success(status === 'completed' ? 'Marked as completed' : 'Interview cancelled');
      reload();
      emitRefresh('pipeline');
    } catch (e) {
      toast.error('Failed', errMsg(e));
    }
  };
  return (
    <Screen title="Interviews" large onRefresh={reload}>
      <div className="mb-4 mt-3 flex gap-2">
        <Pill active={f === 'upcoming'} onClick={() => setF('upcoming')}>Scheduled</Pill>
        <Pill active={f === 'invited'} onClick={() => setF('invited')}>Invited</Pill>
        <Pill active={f === 'done'} onClick={() => setF('done')}>Past</Pill>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <div className="space-y-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : !list.length ? (
        <Empty icon={<Calendar />} title="Nothing here" text="Invite shortlisted candidates for interviews from a shortlist." />
      ) : (
        <div className="space-y-4">
          {list.map((i, n) => (
            <Reveal key={i.id} i={n}>
              <InterviewCard i={{ ...i, company: i.candidateName }} onClick={() => nav.push('match', { id: i.matchId })} />
              {(i.status === 'scheduled' || i.status === 'invited') && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setEdit(i)}>
                    {i.status === 'invited' ? 'Schedule' : 'Reschedule'}
                  </Button>
                  <Button size="sm" variant="outline" icon={<CheckCircle2 />} onClick={() => setStatus(i, 'completed')}>
                    Done
                  </Button>
                  <Button size="sm" variant="danger" icon={<XCircle />} onClick={() => setStatus(i, 'cancelled')}>
                    Cancel
                  </Button>
                </div>
              )}
              {i.status === 'completed' && i.rating ? (
                <p className="mt-1.5 flex items-center gap-1 px-1 text-[12.5px] text-muted">
                  <Star className="size-3.5 fill-warn text-warn" /> {i.rating}/5 {i.feedback ? `· ${i.feedback.slice(0, 60)}` : ''}
                </p>
              ) : null}
            </Reveal>
          ))}
        </div>
      )}
      <InterviewSheet open={!!edit} existing={edit} candidateName={edit?.candidateName || ''} onClose={() => setEdit(null)} onSaved={() => { reload(); emitRefresh('pipeline'); }} />
    </Screen>
  );
}

// ---------------------------------------------------------------- Assistant
interface AssistantResult {
  query: string;
  answer: string;
  chips: string[];
  warning?: string;
  shortlist: { id: string; name: string; jdTitle: string } | null;
  results: { candidate: CandidateCardData; reasons: string[]; match: { score: number; rank: number | null; eligible: boolean; id: string } | null }[];
}
const SUGGESTIONS = ['React developers with real projects in Pune', 'Who knows Python and SQL with an internship?', 'Candidates with AWS certification', 'Who meets all must-haves in my latest shortlist?'];

export function AssistantScreen() {
  const nav = useNav();
  const toast = useToast();
  const sls = useApi<{ shortlists: { id: string; name: string; jdTitle: string }[] }>('/recruiter/shortlists');
  const [scope, setScope] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<AssistantResult[]>([]);
  const ask = async (text: string) => {
    const query = text.trim();
    if (query.length < 3) return;
    setBusy(true);
    setQ('');
    haptic('light');
    try {
      const r = await api.post<AssistantResult>('/recruiter/assistant', { query, shortlistId: scope || null });
      setHistory((h) => [r, ...h]);
    } catch (e) {
      toast.error('Could not answer', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex h-full flex-col">
      <Screen title="Assistant" large className="!h-auto min-h-0 flex-1" subtitle="Ask about your candidates in plain English">
        {sls.data?.shortlists.length ? (
          <div className="mt-4">
            <Select label="Search in" value={scope} onChange={setScope} placeholder="All visible candidates" options={sls.data.shortlists.map((s) => ({ value: s.id, label: `${s.jdTitle} · ${s.name}` }))} />
          </div>
        ) : null}
        {!history.length && !busy && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-2">
            <div className="flex flex-col items-center py-6 text-center">
              <div className="grad-brand floaty mb-4 flex size-16 items-center justify-center rounded-[22px] text-white shadow-[var(--shadow-float)]">
                <Bot className="size-8" />
              </div>
              <p className="text-[17px] font-bold text-ink">What are you looking for?</p>
              <p className="mt-1 max-w-[290px] text-[13.5px] text-muted">The assistant reads your question, applies filters and explains every result with evidence.</p>
            </div>
            <div className="space-y-2">
              {SUGGESTIONS.map((s, i) => (
                <motion.button key={s} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.06 }} onClick={() => ask(s)} className="tap flex w-full items-center gap-3 rounded-2xl border border-line bg-white p-3.5 text-left text-[14px] font-medium text-ink shadow-sm">
                  <Sparkles className="size-4 shrink-0 text-violet" /> {s}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
        {busy && (
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-violet-50 p-4">
            <Bot className="size-5 text-violet" />
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="size-2 rounded-full bg-violet" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
              ))}
            </div>
          </div>
        )}
        <AnimatePresence initial={false}>
          {history.map((r, hi) => (
            <motion.div key={hi + r.query} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
              <div className="flex justify-end">
                <p className="grad-brand max-w-[85%] rounded-[20px] rounded-br-md px-4 py-2.5 text-[14.5px] text-white">{r.query}</p>
              </div>
              <div className="mt-3 rounded-[22px] bg-soft p-4">
                <p data-selectable className="whitespace-pre-line text-[14px] leading-relaxed text-ink">{r.answer}</p>
                {r.chips.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {r.chips.map((c) => (
                      <Badge key={c} tone="blue">{c}</Badge>
                    ))}
                  </div>
                )}
                {r.warning && <p className="mt-2 text-[12px] text-warn">{r.warning}</p>}
              </div>
              <div className="mt-3 space-y-3">
                {r.results.slice(0, 10).map((x, i) => (
                  <Reveal key={x.candidate.id} i={i}>
                    <CandidateRow c={x.candidate} onClick={() => (x.match ? nav.push('match', { id: x.match.id }) : nav.push('candidate', { id: x.candidate.id }))} right={x.match ? <Badge tone="navy">{Math.round(x.match.score)}</Badge> : undefined} />
                    {x.reasons.length > 0 && (
                      <ul className="mt-1.5 space-y-1 px-2">
                        {x.reasons.slice(0, 3).map((re, k) => (
                          <li key={k} className="flex gap-1.5 text-[12.5px] leading-snug text-muted">
                            <Check className="mt-0.5 size-3.5 shrink-0 text-good" /> {re}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Reveal>
                ))}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </Screen>
      <div className="safe-bottom shrink-0 border-t border-line/70 bg-white px-3 pt-2.5">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about candidates…" className="h-[48px] min-w-0 flex-1 rounded-full bg-soft px-5 text-[15.5px] outline-none placeholder:text-faint" />
          <motion.button whileTap={{ scale: 0.9 }} type="submit" disabled={q.trim().length < 3 || busy} aria-label="Ask" className="grad-brand flex size-12 shrink-0 items-center justify-center rounded-full text-white shadow-[var(--shadow-float)] disabled:opacity-40">
            <Send className="size-5" />
          </motion.button>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Compare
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
  reqMatrix: { id: string; label: string; priority: string; cells: { candidateId: string; status: string; satisfied: boolean }[] }[];
}

export function CompareScreen({ params }: { params: Params }) {
  const toast = useToast();
  const [shortlistId, setShortlistId] = useState<string>(params.shortlistId || '');
  const [ids, setIds] = useState<string[]>(params.ids || []);
  const sls = useApi<{ shortlists: { id: string; name: string; jdTitle: string }[] }>('/recruiter/shortlists');
  const ranked = useApi<{ ranked: { candidateId: string; rank: number; score: number; candidate: CandidateCardData }[] }>(shortlistId && !params.ids ? `/recruiter/shortlists/${shortlistId}` : null, [shortlistId]);
  const [data, setData] = useState<CompareData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [narr, setNarr] = useState<string | null>(null);
  const [narrBusy, setNarrBusy] = useState(false);
  const ready = ids.length >= 2;

  useEffect(() => {
    if (!ready) return setData(null);
    setLoading(true);
    setError('');
    setNarr(null);
    api
      .post<CompareData>('/recruiter/compare', { candidateIds: ids, shortlistId: shortlistId || null })
      .then(setData)
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  }, [ids.join(','), shortlistId]); // eslint-disable-line react-hooks/exhaustive-deps

  const explain = async () => {
    setNarrBusy(true);
    try {
      const r = await api.post<{ text: string }>('/recruiter/compare/narrative', { candidateIds: ids, shortlistId: shortlistId || null });
      setNarr(r.text);
    } catch (e) {
      toast.error('Could not explain', errMsg(e));
    } finally {
      setNarrBusy(false);
    }
  };

  const metric = (label: string, get: (r: CompareRow) => React.ReactNode) => (
    <div className="flex border-b border-line/60 last:border-0">
      <div className="sticky left-0 z-[1] w-[112px] shrink-0 bg-white py-3 pr-2 text-[12.5px] font-semibold text-muted">{label}</div>
      {data!.rows.map((r) => (
        <div key={r.candidateId} className="w-[150px] shrink-0 px-2 py-3 text-[13.5px] text-ink">
          {get(r)}
        </div>
      ))}
    </div>
  );

  return (
    <Screen title="Compare" large subtitle={data?.jobTitle || 'Side-by-side, evidence first'}>
      {!params.ids && (
        <div className="mt-4">
          <Select label="Shortlist" value={shortlistId} onChange={(v) => { setShortlistId(v); setIds([]); }} placeholder="Choose a shortlist" options={(sls.data?.shortlists || []).map((s) => ({ value: s.id, label: `${s.jdTitle} · ${s.name}` }))} />
          {shortlistId && (
            <>
              <p className="mb-2 text-[13.5px] font-semibold text-ink">Pick 2–6 candidates</p>
              {ranked.loading && !ranked.data ? (
                <SkeletonList rows={3} />
              ) : (
                <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
                  {(ranked.data?.ranked || []).map((r) => {
                    const on = ids.includes(r.candidateId);
                    return (
                      <motion.button
                        key={r.candidateId}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setIds((s) => (on ? s.filter((x) => x !== r.candidateId) : s.length < 6 ? [...s, r.candidateId] : s))}
                        className={cn('flex w-[92px] shrink-0 flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5', on ? 'border-blue bg-blue-50' : 'border-line bg-white')}
                      >
                        <Avatar name={r.candidate.fullName} path={r.candidate.avatarPath} size={42} />
                        <span className="w-full truncate text-center text-[12px] font-semibold text-ink">{r.candidate.fullName.split(' ')[0]}</span>
                        <span className="text-[11px] font-bold text-blue">{Math.round(r.score)}</span>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {!ready ? (
        <Empty icon={<GitCompare />} title="Select at least two candidates" text="Compare scores, must-haves, evidence quality, strengths and gaps side by side." />
      ) : error ? (
        <div className="mt-4"><ErrorBox message={error} /></div>
      ) : loading || !data ? (
        <Skeleton className="mt-4 h-96" />
      ) : (
        <>
          <Reveal>
            <div className="no-scrollbar -mx-4 mt-4 overflow-x-auto px-4">
              <div className="w-max rounded-[22px] border border-line/70 bg-white px-3 shadow-[var(--shadow-card)]">
                <div className="flex border-b border-line">
                  <div className="sticky left-0 z-[1] w-[112px] shrink-0 bg-white" />
                  {data.rows.map((r) => (
                    <div key={r.candidateId} className="w-[150px] shrink-0 px-2 py-3 text-center">
                      <Avatar name={r.name} size={44} className="mx-auto" />
                      <p className="mt-1.5 truncate text-[14px] font-bold text-ink">{r.name}</p>
                      {r.score !== null && <p className="grad-text text-[20px] font-bold">{Math.round(r.score)}</p>}
                    </div>
                  ))}
                </div>
                {metric('Must-haves', (r) => r.mandatoryMet || '—')}
                {metric('Preferred', (r) => r.preferredMet || '—')}
                {metric('Evidence', (r) => <Badge tone={r.evidenceQuality.level === 'Strong' ? 'good' : r.evidenceQuality.level === 'Moderate' ? 'warn' : 'bad'}>{r.evidenceQuality.level}</Badge>)}
                {metric('Education', (r) => <span className="line-clamp-2">{r.education || '—'}</span>)}
                {metric('Location', (r) => r.location || '—')}
                {metric('Experience', (r) => `${r.experienceYears} yrs`)}
                {metric('Projects', (r) => `${r.projects} (${r.githubProjects} on GitHub)`)}
                {metric('Internships', (r) => r.internships)}
                {metric('Certifications', (r) => r.certifications)}
                {metric('Strengths', (r) => <ul className="space-y-1 text-[12.5px]">{r.strengths.slice(0, 3).map((s, i) => <li key={i} className="text-good">+ {s}</li>)}</ul>)}
                {metric('Gaps', (r) => <ul className="space-y-1 text-[12.5px]">{[...r.missing, ...r.limitations].slice(0, 3).map((s, i) => <li key={i} className="text-bad">– {s}</li>)}</ul>)}
              </div>
            </div>
          </Reveal>
          {data.reqMatrix.length > 0 && (
            <Section title="Requirement by requirement">
              <div className="space-y-2">
                {data.reqMatrix.map((q) => (
                  <Card key={q.id} className="!p-3.5">
                    <p className="text-[14px] font-semibold text-ink">
                      {q.label} {q.priority === 'mandatory' && <span className="text-[10.5px] font-bold uppercase text-bad">must</span>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {q.cells.map((c) => {
                        const name = data.rows.find((r) => r.candidateId === c.candidateId)?.name.split(' ')[0] || '';
                        return (
                          <Badge key={c.candidateId} tone={c.satisfied ? 'good' : 'bad'} icon={c.satisfied ? <CheckCircle2 /> : <XCircle />}>
                            {name}
                          </Badge>
                        );
                      })}
                    </div>
                  </Card>
                ))}
              </div>
            </Section>
          )}
          <Section title="Summary">
            {narr ? (
              <Card>
                <p data-selectable className="whitespace-pre-line text-[14px] leading-relaxed text-body">{narr}</p>
              </Card>
            ) : (
              <Button block variant="secondary" loading={narrBusy} icon={<Wand2 />} onClick={explain}>
                Explain the comparison
              </Button>
            )}
          </Section>
        </>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- More tab
export function MoreTab() {
  const nav = useNav();
  const { user, logout } = useAuth();
  const badges = useBadges(true);
  const confirm = useConfirm();
  return (
    <Screen title="More" large tabbar back={false}>
      <Reveal>
        <Card className="mt-4 flex items-center gap-3.5" onClick={() => nav.push('recruiterProfile')}>
          <Avatar name={user?.fullName} path={user?.avatarPath} size={56} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold text-ink">{user?.fullName}</p>
            <p className="truncate text-[13.5px] text-muted">{[user?.designation, user?.company].filter(Boolean).join(' · ') || user?.email}</p>
          </div>
          <ChevronRight className="size-5 text-faint" />
        </Card>
      </Reveal>
      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Hiring tools</p>
      <Reveal>
        <Group>
          <ListRow icon={<Bot />} tone="violet" title="AI assistant" sub="Ask about candidates in plain English" onClick={() => nav.push('assistant')} />
          <ListRow icon={<GitCompare />} title="Compare candidates" sub="Side-by-side evidence" onClick={() => nav.push('compare', {})} />
          <ListRow icon={<Calendar />} tone="good" title="Interviews" onClick={() => nav.push('interviews')} />
          <ListRow icon={<ListChecks />} tone="warn" title="Shortlists" onClick={() => nav.setTab('jobs')} />
        </Group>
      </Reveal>
      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Account</p>
      <Reveal>
        <Group>
          <ListRow icon={<Bell />} title="Notifications" right={badges.notifications ? <Badge tone="bad">{badges.notifications}</Badge> : undefined} onClick={() => nav.push('notifications')} />
          <ListRow icon={<ActivityIcon />} tone="gray" title="Activity log" onClick={() => nav.push('activity')} />
          <ListRow icon={<Building2 />} title="Company profile" onClick={() => nav.push('recruiterProfile')} />
          <ListRow icon={<Settings />} tone="gray" title="Settings & security" onClick={() => nav.push('account')} />
          <ListRow icon={<User />} tone="bad" danger title="Log out" onClick={async () => (await confirm({ title: 'Log out?', confirm: 'Log out' })) && logout()} />
        </Group>
      </Reveal>
    </Screen>
  );
}

// ---------------------------------------------------------------- Recruiter profile
interface RProfile {
  fullName: string;
  email: string;
  company: string;
  designation: string;
  phone: string;
  city: string;
  state: string;
  website: string;
  linkedinUrl: string;
  industry: string;
  about: string;
}
export function RecruiterProfileScreen() {
  const toast = useToast();
  const { refresh } = useAuth();
  const { data, loading, error, reload } = useApi<{ profile: RProfile }>('/recruiter/profile');
  const [f, setF] = useState<RProfile | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data && !f) setF(data.profile);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof RProfile) => (e: { target: { value: string } }) => setF((s) => (s ? { ...s, [k]: e.target.value } : s));
  const save = async () => {
    if (!f) return;
    setSaving(true);
    setErrors({});
    try {
      const { email: _e, ...body } = f;
      await api.put('/recruiter/profile', body);
      await refresh();
      toast.success('Profile saved');
    } catch (e) {
      setErrors((e as { fields?: Record<string, string> }).fields || {});
      toast.error('Could not save', errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Screen title="Company profile" footer={<Button block loading={saving} disabled={!f} onClick={save}>Save profile</Button>}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading || !f ? (
        <Skeleton className="mt-4 h-96" />
      ) : (
        <div className="pt-3">
          <div className="mb-5 flex items-center gap-3 rounded-[22px] bg-gradient-to-br from-blue-50 to-violet-50 p-4">
            <Avatar name={f.fullName} size={56} />
            <div className="min-w-0">
              <p className="truncate text-[16px] font-bold text-ink">{f.fullName}</p>
              <p className="truncate text-[13px] text-muted">{f.email}</p>
            </div>
          </div>
          <Input label="Full name" value={f.fullName} onChange={set('fullName')} error={errors.fullName} />
          <Input label="Company" required icon={<Building2 />} value={f.company} onChange={set('company')} error={errors.company} />
          <Input label="Designation" icon={<Briefcase />} value={f.designation} onChange={set('designation')} />
          <Input label="Industry" value={f.industry} onChange={set('industry')} placeholder="e.g. IT services" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="City" value={f.city} onChange={set('city')} />
            <Input label="State" value={f.state} onChange={set('state')} />
          </div>
          <Input label="Phone" type="tel" value={f.phone} onChange={set('phone')} error={errors.phone} />
          <Input label="Website" type="url" autoCapitalize="none" value={f.website} onChange={set('website')} error={errors.website} placeholder="https://" />
          <Input label="LinkedIn" type="url" autoCapitalize="none" value={f.linkedinUrl} onChange={set('linkedinUrl')} error={errors.linkedinUrl} placeholder="https://linkedin.com/company/…" />
          <Textarea label="About the company" rows={5} value={f.about} onChange={set('about')} />
          <p className="text-[12.5px] text-muted">Candidates see this on their application page.</p>
        </div>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- Activity
export function ActivityScreen() {
  const { data, loading, error, reload } = useApi<{ activities: Activity[] }>('/recruiter/activities');
  return (
    <Screen title="Activity" large onRefresh={reload}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <SkeletonList />
      ) : !data?.activities.length ? (
        <Empty icon={<ActivityIcon />} title="No activity yet" />
      ) : (
        <Card className="mt-4">
          <ol className="relative ml-2 border-l-2 border-line">
            {data.activities.map((a, i) => (
              <Reveal key={a.id} i={i}>
                <li className="mb-4 ml-4 last:mb-0">
                  <span className="grad-brand absolute -left-[7px] mt-1.5 size-3 rounded-full ring-4 ring-white" />
                  <p className="text-[14px] leading-snug text-ink">{a.message}</p>
                  <p className="mt-0.5 text-[12px] text-faint">{timeAgo(a.createdAt)}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </Card>
      )}
    </Screen>
  );
}
