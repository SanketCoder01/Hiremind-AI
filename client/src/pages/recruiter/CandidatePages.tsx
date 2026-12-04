import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search, MapPin, SlidersHorizontal, X, Users, GraduationCap, Briefcase, FolderGit2, Award, Github, Linkedin, Globe, FileText, Download, MessageSquare, HelpCircle, StickyNote, Trash2, Sparkles, History, CalendarClock, ExternalLink, CheckCircle2 } from 'lucide-react';
import { Avatar, Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, ScoreRing, Skeleton, SkeletonCards, Tabs } from '../../components/ui/Feedback';
import { Button, IconButton } from '../../components/ui/Button';
import { Select, Switch, TagInput, Textarea } from '../../components/ui/Field';
import { useConfirm, useToast } from '../../components/ui/Overlay';
import { AnimatedList, PageTransition, SpotlightCard } from '../../components/fx';
import { CandidateMini, HiddenSkillsList, LinkCheckBadge, PipelineBadge, PlacementBadge, RequirementResultRow, SkillChips } from '../../components/shared';
import { MessageCandidateModal } from '../CommonPages';
import { InterviewModal, StatusActions } from './pipeline';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle, useFreshIds, useMeta } from '../../lib/hooks';
import { useLiveEvent } from '../../lib/realtime';
import { cn, fmtMonth, pluralize, STATUS_LABEL, timeAgo, modeLabel } from '../../lib/utils';
import type { CandidateCardData, HiddenSkill, Interview, LinkCheck, MatchEntry, PipelineStatus, PlacementInfo } from '../../lib/types';

type Card2 = CandidateCardData & { experienceYears: number; skillEvidence: { skill: string; demonstrated: boolean }[]; hiddenSkillCount: number; hasResume?: boolean };
interface DbData {
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  candidates: Card2[];
  facets: { states: { name: string; value: number }[]; regions: { name: string; value: number }[] };
}
const REGIONS = ['North', 'South', 'East', 'West', 'Central', 'North-East'];

export function CandidateDatabase() {
  useDocumentTitle('Candidate database');
  const meta = useMeta();
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) || '';
  const list = (k: string) => (params.get(k) ? params.get(k)!.split(',') : []);
  const [q, setQ] = useState(get('q'));
  const [showFilters, setShowFilters] = useState(false);
  const query = params.toString();
  const { data, loading, error, reload } = useApi<DbData>(`/recruiter/candidates?${query}`, [query]);
  useLiveEvent(['candidates_changed'], () => reload());
  const freshCands = useFreshIds(data?.candidates);
  useEffect(() => {
    setQ(get('q'));
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const setParam = (k: string, v: string | string[]) => {
    const p = new URLSearchParams(params);
    const val = Array.isArray(v) ? v.join(',') : v;
    if (val) p.set(k, val);
    else p.delete(k);
    if (k !== 'page') p.delete('page'); // a new filter starts again at page 1
    setParams(p, { replace: true });
  };
  const clearAll = () => setParams(new URLSearchParams(), { replace: true });
  const active = [...params.keys()].filter((k) => k !== 'sort' && k !== 'page').length;
  const skillsSel = list('skills');

  const filters = (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[13px] font-medium text-ink">Region</p>
        <div className="flex flex-wrap gap-1.5">
          {REGIONS.map((r) => {
            const on = list('regions').includes(r);
            const n = data?.facets.regions.find((x) => x.name === r)?.value || 0;
            return (
              <button key={r} aria-pressed={on} onClick={() => setParam('regions', on ? list('regions').filter((x) => x !== r) : [...list('regions'), r])} className={cn('rounded-full border px-3 py-1 text-[12.5px]', on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line text-body hover:border-brand-300')}>
                {r} <span className="text-muted">{n}</span>
              </button>
            );
          })}
        </div>
      </div>
      <TagInput label="States" value={list('states')} onChange={(v) => setParam('states', v)} suggestions={meta?.states || []} placeholder="e.g. Maharashtra" />
      <TagInput label="Cities" value={list('cities')} onChange={(v) => setParam('cities', v)} suggestions={meta?.cities || []} placeholder="e.g. Pune" />
      <TagInput label="Technical skills (all of)" value={skillsSel} onChange={(v) => setParam('skills', v)} suggestions={meta?.skills.map((s) => s.name) || []} placeholder="e.g. React, AWS" />
      <Switch checked={get('evidence') === '1'} onChange={(v) => setParam('evidence', v ? '1' : '')} label="Only demonstrated skills" description="Require project, internship or certification evidence, not just a listed skill." />
      <Select label="Education (minimum)" value={get('education')} onChange={(e) => setParam('education', e.target.value)} placeholder="Any" options={[{ value: 'diploma', label: 'Diploma' }, { value: 'bachelor', label: "Bachelor's" }, { value: 'master', label: "Master's" }, { value: 'phd', label: 'PhD' }]} />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Experience" value={get('minYears')} onChange={(e) => setParam('minYears', e.target.value)} placeholder="Any" options={['0.5', '1', '2', '3', '5'].map((y) => ({ value: y, label: `${y}+ yrs` }))} />
        <Select label="Internships" value={get('minInternships')} onChange={(e) => setParam('minInternships', e.target.value)} placeholder="Any" options={['1', '2', '3'].map((y) => ({ value: y, label: `${y}+` }))} />
      </div>
      <Select label="Preferred work mode" value={get('workMode')} onChange={(e) => setParam('workMode', e.target.value)} placeholder="Any" options={[{ value: 'remote', label: 'Remote' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'onsite', label: 'On-site' }]} />
      <Select label="Preferred work location" value={get('preferredLocation')} onChange={(e) => setParam('preferredLocation', e.target.value)} placeholder="Any" options={meta?.cities || []} />
      <Switch checked={get('hasCertification') === '1'} onChange={(v) => setParam('hasCertification', v ? '1' : '')} label="Has certifications" />
      {active > 0 && (
        <Button variant="ghost" size="sm" icon={<X className="size-3.5" />} onClick={clearAll}>
          Clear all filters
        </Button>
      )}
    </div>
  );

  return (
    <PageTransition>
      <PageHeader title="Candidate database" description="Explore every visible candidate by region, skills and experience. New registrations and profile updates appear live." />
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setParam('q', q.trim());
        }}
        className="mb-5 flex flex-wrap gap-2"
      >
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, skill, college, project or resume text…" aria-label="Search candidates" className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3 text-[14px] outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100" />
        </div>
        <Button type="submit">Search</Button>
        <Button variant="secondary" className="lg:hidden" icon={<SlidersHorizontal className="size-4" />} onClick={() => setShowFilters((s) => !s)}>
          Filters{active ? ` (${active})` : ''}
        </Button>
        <select value={get('sort') || 'name'} onChange={(e) => setParam('sort', e.target.value === 'name' ? '' : e.target.value)} aria-label="Sort" className="h-11 rounded-xl border border-line bg-white px-3 text-[14px]">
          <option value="name">Sort: name</option>
          <option value="projects">Most projects</option>
          <option value="experience">Most experience</option>
          <option value="recent">Latest graduates</option>
        </select>
      </form>
      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        <aside className={cn('lg:block', showFilters ? 'block' : 'hidden')}>
          <Card className="p-5 lg:sticky lg:top-24">{filters}</Card>
        </aside>
        <div>
          <p className="mb-3 text-[13.5px] text-muted" aria-live="polite">
            {loading ? 'Searching…' : data ? `${pluralize(data.total, 'candidate')} found` : ''}
          </p>
          {loading && !data ? (
            <SkeletonCards count={4} className="md:grid-cols-2" />
          ) : error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : !data?.candidates.length ? (
            <EmptyState icon={<Users />} title={active ? 'No candidates match these filters' : 'No candidates yet'} description={active ? 'Remove a filter or broaden the skills.' : 'Candidates appear here as soon as they register and keep their profile visible.'} action={active ? <Button variant="secondary" onClick={clearAll}>Clear filters</Button> : undefined} />
          ) : (
            <AnimatedList className="grid gap-3 md:grid-cols-2">
              {data.candidates.map((c) => (
                <SpotlightCard key={c.id} className={`tl-lift h-full rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] ${freshCands.has(c.id) ? 'tl-new' : ''}`}>
                  <Link to={`/recruiter/candidates/${c.id}`} className="block p-5">
                    <CandidateMini c={c} right={c.hiddenSkillCount > 0 ? <Badge tone="info" icon={<Sparkles />}>{c.hiddenSkillCount} inferred</Badge> : undefined} />
                    <div className="mt-3">
                      <SkillChips skills={c.skills} highlight={skillsSel} />
                    </div>
                    {c.skillEvidence.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {c.skillEvidence.map((s) => (
                          <Badge key={s.skill} tone={s.demonstrated ? 'brand' : 'claim'}>
                            {s.skill}: {s.demonstrated ? 'demonstrated' : 'claimed'}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
                      <span className="inline-flex items-center gap-1"><GraduationCap className="size-3.5" />{c.education || 'No education added'}</span>
                      <span className="inline-flex items-center gap-1"><FolderGit2 className="size-3.5" />{c.projects}</span>
                      <span className="inline-flex items-center gap-1"><Briefcase className="size-3.5" />{c.internships} intern · {c.experienceYears} yr</span>
                      <span className="inline-flex items-center gap-1"><Award className="size-3.5" />{c.certifications}</span>
                      {c.hasResume && <span className="inline-flex items-center gap-1"><FileText className="size-3.5" />Resume</span>}
                    </div>
                  </Link>
                </SpotlightCard>
              ))}
            </AnimatedList>
          )}
          {data && data.pages > 1 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[13.5px] text-muted">
              <span>
                Showing {(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} of {data.total}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" disabled={data.page <= 1} onClick={() => (setParam('page', String(data.page - 1)), window.scrollTo({ top: 0, behavior: 'smooth' }))}>
                  Previous
                </Button>
                <span className="tabular-nums">
                  Page {data.page} of {data.pages}
                </span>
                <Button variant="secondary" size="sm" disabled={data.page >= data.pages} onClick={() => (setParam('page', String(data.page + 1)), window.scrollTo({ top: 0, behavior: 'smooth' }))}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}

// ---------------- Candidate detail ----------------
interface Detail {
  candidate: {
    id: string; fullName: string; headline?: string | null; summary?: string | null; city?: string | null; state?: string | null; region: string; avatarPath?: string | null;
    githubUrl?: string | null; linkedinUrl?: string | null; portfolioUrl?: string | null; otherLinks: { label: string; url: string }[]; resumeName: string | null; resumeText?: string | null;
    githubCheck?: LinkCheck | null;
    employmentStatus?: string | null;
    skills: { id: string; name: string; category: string; proficiency: string; years: number }[];
    education: { id: string; degree: string; specialization?: string | null; institution: string; university?: string | null; startYear?: number | null; graduationYear?: number | null; score?: string | null; coursework?: string | null }[];
    projects: { id: string; title: string; description: string; technologies: string[]; startDate?: string | null; endDate?: string | null; githubUrl?: string | null; liveUrl?: string | null; demoUrl?: string | null; linkCheck?: LinkCheck | null }[];
    internships: { id: string; organization: string; role: string; kind: string; startDate?: string | null; endDate?: string | null; responsibilities?: string | null; technologies: string[]; achievements?: string | null; links: string[] }[];
    certifications: { id: string; name: string; issuer: string; issueDate?: string | null; credentialId?: string | null; verificationUrl?: string | null }[];
    preferences: { preferredStates: string[]; preferredCities: string[]; workModes: string[]; jobTypes: string[]; openToRelocate: boolean };
    experience: { years: number; internshipCount: number; internshipMonths: number; fullTimeMonths: number };
  };
  hiddenSkills: HiddenSkill[];
  placement?: PlacementInfo;
  matches: (MatchEntry & { shortlistName: string; jdId: string; jobTitle: string })[];
  notes: { id: string; body: string; createdAt: string }[];
  history: { id: string; matchId: string; from: PipelineStatus | null; to: PipelineStatus; note: string | null; createdAt: string }[];
  interviews: Interview[];
}

const Ext = ({ href, icon, label }: { href?: string | null; icon: ReactNode; label: string }) =>
  href ? (
    <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[13px] text-body hover:border-brand-300 hover:text-brand-700 [&_svg]:size-4">
      {icon} {label} <ExternalLink className="!size-3 text-muted" />
    </a>
  ) : null;

export function CandidateDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data, loading, error, reload, setData } = useApi<Detail>(`/recruiter/candidates/${id}`, [id]);
  useDocumentTitle(data?.candidate.fullName || 'Candidate');
  useLiveEvent(['candidates_changed'], () => reload());
  const toast = useToast();
  const confirm = useConfirm();
  const [tab, setTab] = useState<'match' | 'profile' | 'notes'>('match');
  const [matchId, setMatchId] = useState<string | null>(params.get('match'));
  const [msg, setMsg] = useState<'message' | 'info_request' | null>(null);
  const [invite, setInvite] = useState(false);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const match = useMemo(() => data?.matches.find((m) => m.id === matchId) || data?.matches[0] || null, [data, matchId]);
  useEffect(() => {
    if (data && !data.matches.length) setTab('profile');
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-96" />
      </div>
    );
  if (!data) return null;
  const c = data.candidate;

  const addNote = async () => {
    if (!note.trim()) return;
    setSavingNote(true);
    try {
      const r = await api.post<{ note: Detail['notes'][number] }>(`/recruiter/candidates/${c.id}/notes`, { body: note });
      setData((d) => (d ? { ...d, notes: [r.note, ...d.notes] } : d));
      setNote('');
      toast.success('Note saved', 'Only you can see internal notes.');
    } catch (e) {
      toast.error('Could not save note', (e as ApiError).message);
    } finally {
      setSavingNote(false);
    }
  };
  const delNote = async (nid: string) => {
    if (!(await confirm({ title: 'Delete note?', message: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    await api.del(`/recruiter/notes/${nid}`);
    setData((d) => (d ? { ...d, notes: d.notes.filter((n) => n.id !== nid) } : d));
  };
  const verifyLinks = async () => {
    setVerifying(true);
    try {
      const r = await api.post<{ profile: LinkCheck | null; projects: Record<string, LinkCheck> }>(`/recruiter/candidates/${c.id}/verify-links`);
      const all = [r.profile, ...Object.values(r.projects)].filter(Boolean) as LinkCheck[];
      const ok = all.filter((x) => x.status === 'verified' || x.status === 'reachable').length;
      if (!all.length) toast.info('No links to check', 'This candidate has not added GitHub or project links.');
      else toast.success('Links checked', `${ok} of ${all.length} link${all.length === 1 ? '' : 's'} verified.`);
      reload();
    } catch (e) {
      toast.error('Could not check links', (e as ApiError).message);
    } finally {
      setVerifying(false);
    }
  };
  const openInterview = data.interviews.find((i) => i.matchId === match?.id && ['invited', 'scheduled'].includes(i.status));

  return (
    <PageTransition>
      <Card className="mb-5 p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <Avatar name={c.fullName} path={c.avatarPath} size={76} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[26px] font-semibold">{c.fullName}</h1>
              <PlacementBadge p={data.placement} />
            </div>
            <p className="text-[14.5px] text-body">{c.headline || c.employmentStatus || 'Candidate'}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
              <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{[c.city, c.state].filter(Boolean).join(', ') || '—'} · {c.region} region</span>
              <span>{c.experience.years} yr experience · {pluralize(c.experience.internshipCount, 'internship')}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Ext href={c.githubUrl} icon={<Github />} label="GitHub" />
              {c.githubUrl && c.githubCheck && <LinkCheckBadge check={c.githubCheck} />}
              <Ext href={c.linkedinUrl} icon={<Linkedin />} label="LinkedIn" />
              <Ext href={c.portfolioUrl} icon={<Globe />} label="Portfolio" />
              {c.otherLinks.map((l) => (
                <Ext key={l.url} href={l.url} icon={<Globe />} label={l.label} />
              ))}
              {c.resumeName && (
                <button onClick={() => api.download(`/recruiter/candidates/${c.id}/resume`, c.resumeName || 'resume').catch((e) => toast.error('Download failed', e.message))} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-[13px] text-body hover:border-brand-300 hover:text-brand-700">
                  <Download className="size-4" /> Resume
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
            <Button icon={<MessageSquare className="size-4" />} onClick={() => setMsg('message')}>
              Message
            </Button>
            <Button variant="secondary" icon={<HelpCircle className="size-4" />} onClick={() => setMsg('info_request')}>
              Request information
            </Button>
            <Button variant="secondary" icon={<Github className="size-4" />} loading={verifying} onClick={verifyLinks}>
              Verify GitHub links
            </Button>
          </div>
        </div>
        {match && (
          <div className="mt-5 flex flex-col gap-4 rounded-xl border border-line bg-mist/50 p-4 md:flex-row md:items-center">
            <ScoreRing value={match.score} size={60} stroke={5} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-ink">{match.jobTitle}</p>
                <PipelineBadge status={match.status} />
                {!match.eligible && <Badge tone="miss">Not eligible</Badge>}
              </div>
              {data.matches.length > 1 ? (
                <select value={match.id} onChange={(e) => setMatchId(e.target.value)} className="mt-1 h-8 rounded-lg border border-line bg-white px-2 text-[12.5px]" aria-label="Choose shortlist">
                  {data.matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.shortlistName} {m.rank ? `(#${m.rank})` : '(not eligible)'}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-[12.5px] text-muted">{match.shortlistName} {match.rank ? `· rank #${match.rank}` : ''}</p>
              )}
              {openInterview && (
                <p className="mt-1 flex items-center gap-1 text-[12.5px] text-brand-700">
                  <CalendarClock className="size-3.5" /> Interview {openInterview.status === 'scheduled' ? `on ${openInterview.date} at ${openInterview.time} (${modeLabel(openInterview.mode)})` : 'invitation sent — not yet scheduled'}
                </p>
              )}
            </div>
            <StatusActions matchId={match.id} status={match.status} candidateName={c.fullName} onChanged={reload} onInvite={() => setInvite(true)} placement={data.placement} />
          </div>
        )}
      </Card>

      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          ...(data.matches.length ? [{ value: 'match' as const, label: 'JD match explanation' }] : []),
          { value: 'profile' as const, label: 'Full profile' },
          { value: 'notes' as const, label: 'Notes & history', count: data.notes.length },
        ]}
      />

      {tab === 'match' && match && (
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-3">
            <Card className="p-5">
              <p className="text-[14.5px] text-body">{match.explanation}</p>
            </Card>
            {match.requirements.map((r, i) => (
              <RequirementResultRow key={r.requirementId} r={r} defaultOpen={i < 2} />
            ))}
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader title="Score breakdown" description="Weighted and fully traceable" />
              <ul className="space-y-3 p-5">
                {match.breakdown.map((b) => (
                  <li key={b.key}>
                    <div className="flex justify-between text-[13px]">
                      <span>{b.label} <span className="text-muted">· {b.weight}%</span></span>
                      <span className="font-medium tabular-nums">{b.points.toFixed(1)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-mist-2">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${b.value * 100}%` }} />
                    </div>
                  </li>
                ))}
                <li className="flex justify-between border-t border-line pt-3 text-[14px] font-semibold text-ink">
                  <span>Total</span>
                  <span>{match.score.toFixed(1)} / 100</span>
                </li>
              </ul>
            </Card>
            <Card>
              <CardHeader title="Hidden skill detection" description="Demonstrated in experience, not listed by the candidate" />
              <div className="p-5">
                <HiddenSkillsList items={data.hiddenSkills} />
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'profile' && <ProfileView d={data} />}

      {tab === 'notes' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title="Internal notes" description="Private to you. Never shown to the candidate." />
            <div className="p-5">
              <Textarea label="Add a note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Strong AWS answers in screening call" />
              <Button className="mt-3" size="sm" loading={savingNote} disabled={!note.trim()} onClick={addNote} icon={<StickyNote className="size-3.5" />}>
                Save note
              </Button>
              <ul className="mt-5 space-y-3">
                {data.notes.map((n) => (
                  <li key={n.id} className="group rounded-xl border border-line bg-mist/40 p-3">
                    <div className="flex items-start gap-2">
                      <p className="flex-1 whitespace-pre-line text-[14px] text-body">{n.body}</p>
                      <IconButton label="Delete note" onClick={() => delNote(n.id)}>
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </div>
                    <p className="mt-1 text-[12px] text-muted">{timeAgo(n.createdAt)}</p>
                  </li>
                ))}
                {!data.notes.length && <li className="text-[14px] text-muted">No notes yet.</li>}
              </ul>
            </div>
          </Card>
          <Card>
            <CardHeader title="Status history" />
            <ul className="space-y-3 p-5">
              {data.history.map((h) => (
                <li key={h.id} className="flex gap-3">
                  <History className="mt-0.5 size-4 text-brand-600" />
                  <div>
                    <p className="text-[14px] text-ink">
                      {h.from ? STATUS_LABEL[h.from] : 'New'} → <b>{STATUS_LABEL[h.to]}</b>
                    </p>
                    {h.note && <p className="text-[13px] text-muted">{h.note}</p>}
                    <p className="text-[12px] text-muted">{new Date(h.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                  </div>
                </li>
              ))}
              {!data.history.length && <li className="text-[14px] text-muted">No status changes yet.</li>}
            </ul>
          </Card>
        </div>
      )}

      <MessageCandidateModal open={!!msg} mode={msg || 'message'} onClose={() => setMsg(null)} candidateId={c.id} candidateName={c.fullName} />
      {match && <InterviewModal open={invite} onClose={() => setInvite(false)} matchId={match.id} candidateName={c.fullName} existing={openInterview || null} onSaved={reload} />}
    </PageTransition>
  );
}

function ProfileView({ d }: { d: Detail }) {
  const c = d.candidate;
  const groups = useMemo(() => {
    const m = new Map<string, typeof c.skills>();
    for (const s of c.skills) (m.get(s.category) || m.set(s.category, []).get(s.category)!).push(s);
    return [...m.entries()];
  }, [c.skills]);
  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-5">
        {c.summary && (
          <Card className="p-5">
            <h3 className="text-[15px] font-semibold">Profile summary</h3>
            <p className="mt-2 whitespace-pre-line text-[14.5px] text-body">{c.summary}</p>
          </Card>
        )}
        <Card>
          <CardHeader title={`Projects (${c.projects.length})`} />
          <ul className="divide-y divide-line">
            {c.projects.map((p) => (
              <li key={p.id} className="p-5">
                <p className="font-semibold text-ink">{p.title}</p>
                <p className="text-[12.5px] text-muted">{p.startDate ? `${fmtMonth(p.startDate)} – ${fmtMonth(p.endDate)}` : ''}</p>
                <p className="mt-2 text-[14px] text-body">{p.description}</p>
                <div className="mt-2">
                  <SkillChips skills={p.technologies} max={12} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Ext href={p.githubUrl} icon={<Github />} label="Repository" />
                  <Ext href={p.liveUrl} icon={<Globe />} label="Live" />
                  <Ext href={p.demoUrl} icon={<Globe />} label="Demo" />
                </div>
                {(p.githubUrl || p.liveUrl || p.demoUrl) && (
                  <div className="mt-2">
                    <LinkCheckBadge check={p.linkCheck} detail />
                  </div>
                )}
              </li>
            ))}
            {!c.projects.length && <li className="p-5 text-[14px] text-muted">No projects added.</li>}
          </ul>
        </Card>
        <Card>
          <CardHeader title={`Internships & experience (${c.internships.length})`} />
          <ul className="divide-y divide-line">
            {c.internships.map((i) => (
              <li key={i.id} className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-ink">{i.role}</p>
                  <Badge tone={i.kind === 'internship' ? 'info' : 'brand'}>{i.kind}</Badge>
                </div>
                <p className="text-[13.5px] text-body">{i.organization} · {fmtMonth(i.startDate)} – {fmtMonth(i.endDate)}</p>
                {i.responsibilities && <p className="mt-2 text-[14px] text-body">{i.responsibilities}</p>}
                {i.achievements && <p className="mt-1 text-[13.5px] text-ink">Achievements: {i.achievements}</p>}
                <div className="mt-2">
                  <SkillChips skills={i.technologies} max={12} />
                </div>
              </li>
            ))}
            {!c.internships.length && <li className="p-5 text-[14px] text-muted">No internships or jobs added.</li>}
          </ul>
        </Card>
        {c.resumeText && (
          <Card>
            <CardHeader title="Resume text" description={`Extracted from ${c.resumeName}. Used as claim-level evidence in matching.`} />
            <pre className="scrollbar-thin max-h-72 overflow-auto whitespace-pre-wrap px-5 py-4 font-sans text-[13px] text-body">{c.resumeText}</pre>
          </Card>
        )}
      </div>
      <div className="space-y-5">
        <Card>
          <CardHeader title="Education" />
          <ul className="divide-y divide-line">
            {c.education.map((e) => (
              <li key={e.id} className="p-5">
                <p className="font-medium text-ink">{e.degree}{e.specialization ? ` — ${e.specialization}` : ''}</p>
                <p className="text-[13.5px] text-body">{e.institution}{e.university ? `, ${e.university}` : ''}</p>
                <p className="text-[12.5px] text-muted">{e.startYear ? `${e.startYear} – ` : ''}{e.graduationYear} {e.score ? `· ${e.score}` : ''}</p>
                {e.coursework && <p className="mt-1 text-[12.5px] text-muted">Coursework: {e.coursework}</p>}
              </li>
            ))}
            {!c.education.length && <li className="p-5 text-[14px] text-muted">No education added.</li>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Skills" description="Listed by the candidate (claims)" />
          <div className="space-y-3 p-5">
            {groups.map(([cat, items]) => (
              <div key={cat}>
                <p className="mb-1.5 text-[12.5px] font-medium text-muted">{cat}</p>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((s) => (
                    <span key={s.id} className="rounded-md bg-mist px-2 py-0.5 text-[12.5px] text-body">
                      {s.name} <span className="text-muted">· {s.proficiency}</span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {!groups.length && <p className="text-[14px] text-muted">No skills listed.</p>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Evidence-based skill analysis" />
          <div className="p-5">
            <HiddenSkillsList items={d.hiddenSkills} />
          </div>
        </Card>
        <Card>
          <CardHeader title={`Certifications (${c.certifications.length})`} />
          <ul className="divide-y divide-line">
            {c.certifications.map((x) => (
              <li key={x.id} className="p-4">
                <p className="text-[14px] font-medium text-ink">{x.name}</p>
                <p className="text-[12.5px] text-muted">{x.issuer}{x.issueDate ? ` · ${fmtMonth(x.issueDate)}` : ''}{x.credentialId ? ` · ${x.credentialId}` : ''}</p>
                {x.verificationUrl && (
                  <a href={x.verificationUrl} target="_blank" rel="noreferrer" className="text-[12.5px] text-brand-700 underline">
                    Verification link (not auto-verified)
                  </a>
                )}
              </li>
            ))}
            {!c.certifications.length && <li className="p-5 text-[14px] text-muted">None.</li>}
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="text-[15px] font-semibold">Preferences</h3>
          <dl className="mt-2 space-y-1 text-[13.5px]">
            <div><dt className="inline text-muted">Locations: </dt><dd className="inline">{[...c.preferences.preferredCities, ...c.preferences.preferredStates].join(', ') || '—'}</dd></div>
            <div><dt className="inline text-muted">Work mode: </dt><dd className="inline">{c.preferences.workModes.map(modeLabel).join(', ') || '—'}</dd></div>
            <div><dt className="inline text-muted">Job type: </dt><dd className="inline">{c.preferences.jobTypes.join(', ') || '—'}</dd></div>
            <div className="flex items-center gap-1"><CheckCircle2 className={cn('size-3.5', c.preferences.openToRelocate ? 'text-brand-600' : 'text-muted')} /> {c.preferences.openToRelocate ? 'Open to relocation' : 'Not open to relocation'}</div>
          </dl>
        </Card>
      </div>
    </div>
  );
}
