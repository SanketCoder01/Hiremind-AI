import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, SlidersHorizontal, MapPin, GraduationCap, FolderGit2, Briefcase, Award, Users, MessageCircle, HelpCircle, BadgeCheck, Github, Linkedin, Globe, ExternalLink, Trash2, Send, StickyNote, Sparkles, Trophy, ChevronDown, FileText, Target, X } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, useDebounced, useMeta } from '../../lib/hooks';
import { useLive } from '../../lib/realtime';
import { useNav, type Params } from '../../lib/nav';
import { cn, fmtMonth, STATUS_LABEL, statusTone, timeAgo } from '../../lib/utils';
import { haptic, openUrl } from '../../lib/env';
import type { CandidateCardData, HiddenSkill, Interview, LinkCheck, MatchEntry, PipelineStatus, PlacementInfo } from '../../lib/types';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Reveal, Section, Skeleton, SkeletonList } from '../../ui/core';
import { Chips, Input, Segmented, Select, TagInput, Textarea, Toggle } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useConfirm, useToast } from '../../ui/Sheet';
import { CheckBadge, CheckResult } from '../candidate/Profile';

type Card2 = CandidateCardData & { experienceYears: number };
interface DbData {
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  candidates: Card2[];
  facets: { states: { name: string; value: number }[]; regions: { name: string; value: number }[] };
}

interface Filters {
  skills: string[];
  regions: string[];
  states: string[];
  education: string;
  minYears: string;
  minInternships: string;
  workMode: string;
  evidence: boolean;
  hasCertification: boolean;
  sort: string;
}
const EMPTY: Filters = { skills: [], regions: [], states: [], education: '', minYears: '', minInternships: '', workMode: '', evidence: false, hasCertification: false, sort: 'name' };

export function PlacementChip({ p }: { p?: PlacementInfo }) {
  if (!p?.placed) return null;
  return (
    <Badge tone={p.openToOffers ? 'warn' : 'good'} icon={<Trophy />}>
      {p.openToOffers ? 'Placed · open to offers' : 'Placed'}
    </Badge>
  );
}

export function CandidateRow({ c, onClick, right }: { c: CandidateCardData; onClick: () => void; right?: React.ReactNode }) {
  return (
    <Card onClick={onClick}>
      <div className="flex items-start gap-3">
        <Avatar name={c.fullName} path={c.avatarPath} size={50} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-[16px] font-bold text-ink">{c.fullName}</p>
            {right}
          </div>
          {c.headline && <p className="truncate text-[13px] text-body">{c.headline}</p>}
          <p className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-muted">
            <MapPin className="size-3.5 shrink-0" /> {[c.city, c.state].filter(Boolean).join(', ') || c.region}
            {c.education && <span className="truncate"> · {c.education}</span>}
          </p>
        </div>
      </div>
      {c.skills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {c.skills.slice(0, 5).map((s) => (
            <Badge key={s} tone="blue">{s}</Badge>
          ))}
          {c.skills.length > 5 && <Badge>+{c.skills.length - 5}</Badge>}
        </div>
      )}
      <div className="mt-3 flex items-center gap-3 text-[12.5px] font-medium text-muted">
        <span className="flex items-center gap-1"><FolderGit2 className="size-3.5" /> {c.projects}</span>
        <span className="flex items-center gap-1"><Briefcase className="size-3.5" /> {c.internships}</span>
        <span className="flex items-center gap-1"><Award className="size-3.5" /> {c.certifications}</span>
        <span className="ml-auto"><PlacementChip p={c.placement} /></span>
      </div>
    </Card>
  );
}

export function CandidatesTab() {
  const nav = useNav();
  const meta = useMeta();
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 400);
  const [f, setF] = useState<Filters>(EMPTY);
  const [draft, setDraft] = useState<Filters>(EMPTY);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Card2[]>([]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    if (dq) p.set('q', dq);
    if (f.skills.length) p.set('skills', f.skills.join(','));
    if (f.regions.length) p.set('regions', f.regions.join(','));
    if (f.states.length) p.set('states', f.states.join(','));
    if (f.education) p.set('education', f.education);
    if (f.minYears) p.set('minYears', f.minYears);
    if (f.minInternships) p.set('minInternships', f.minInternships);
    if (f.workMode) p.set('workMode', f.workMode);
    if (f.evidence) p.set('evidence', '1');
    if (f.hasCertification) p.set('hasCertification', '1');
    if (f.sort !== 'name') p.set('sort', f.sort);
    p.set('pageSize', '20');
    return p.toString();
  }, [dq, f]);

  useEffect(() => {
    setPage(1);
  }, [query]);
  const { data, loading, error, reload } = useApi<DbData>(`/recruiter/candidates?${query}&page=${page}`, [query, page]);
  useEffect(() => {
    if (!data) return;
    setItems((prev) => (data.page === 1 ? data.candidates : [...prev.filter((x) => !data.candidates.some((c) => c.id === x.id)), ...data.candidates]));
  }, [data]);
  useLive(['candidates_changed'], () => {
    setPage(1);
    reload();
  }, 45000);

  // Infinite scroll
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0]?.isIntersecting && data && data.page < data.pages && !loading) setPage((p) => p + 1);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [data, loading]);

  const active = f.skills.length + f.regions.length + f.states.length + (f.education ? 1 : 0) + (f.minYears ? 1 : 0) + (f.minInternships ? 1 : 0) + (f.workMode ? 1 : 0) + (f.evidence ? 1 : 0) + (f.hasCertification ? 1 : 0);

  return (
    <Screen
      title="Candidates"
      large
      tabbar
      back={false}
      onRefresh={() => {
        setPage(1);
        return reload();
      }}
      subtitle={data ? `${data.total.toLocaleString('en-IN')} matching your filters` : ' '}
    >
      <div className="sticky top-0 z-10 -mx-4 bg-white/95 px-4 pb-3 pt-3 backdrop-blur">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, skill, college, city…" className="h-12 w-full rounded-2xl bg-soft pl-10 pr-9 text-[15px] outline-none placeholder:text-faint" />
            {q && (
              <button aria-label="Clear" onClick={() => setQ('')} className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center text-muted">
                <X className="size-4" />
              </button>
            )}
          </div>
          <button
            onClick={() => {
              setDraft(f);
              setOpen(true);
            }}
            className={cn('tap relative flex size-12 items-center justify-center rounded-2xl', active ? 'grad-brand text-white' : 'bg-soft text-ink')}
            aria-label="Filters"
          >
            <SlidersHorizontal className="size-5" />
            {active > 0 && <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-navy text-[11px] font-bold text-white ring-2 ring-white">{active}</span>}
          </button>
        </div>
        {active > 0 && (
          <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto">
            {[...f.skills, ...f.regions, ...f.states, f.education && `${f.education}+`, f.minYears && `${f.minYears}+ yrs`, f.workMode, f.evidence && 'With evidence', f.hasCertification && 'Certified'].filter(Boolean).map((t) => (
              <Badge key={String(t)} tone="blue" className="shrink-0 capitalize">{t}</Badge>
            ))}
            <button onClick={() => setF(EMPTY)} className="shrink-0 px-2 text-[12.5px] font-semibold text-bad">
              Clear
            </button>
          </div>
        )}
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !items.length ? (
        <SkeletonList rows={5} />
      ) : !items.length ? (
        <Empty icon={<Users />} title="No candidates found" text="Try fewer filters or a different search." action={active ? <Button variant="secondary" onClick={() => setF(EMPTY)}>Clear filters</Button> : undefined} />
      ) : (
        <div className="space-y-3">
          {items.map((c, i) => (
            <Reveal key={c.id} i={i % 10}>
              <CandidateRow c={c} onClick={() => nav.push('candidate', { id: c.id })} />
            </Reveal>
          ))}
          <div ref={sentinel} className="flex h-12 items-center justify-center">
            {data && data.page < data.pages ? <span className="size-6 animate-spin rounded-full border-2 border-blue border-t-transparent" /> : <span className="text-[12.5px] text-faint">That's everyone</span>}
          </div>
        </div>
      )}

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        full
        footer={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setDraft(EMPTY)}>
              Reset
            </Button>
            <Button
              block
              onClick={() => {
                setF(draft);
                setOpen(false);
              }}
            >
              Show results
            </Button>
          </div>
        }
      >
        <Select
          label="Sort by"
          value={draft.sort}
          onChange={(v) => setDraft({ ...draft, sort: v })}
          options={[
            { value: 'name', label: 'Name (A–Z)' },
            { value: 'projects', label: 'Most projects' },
            { value: 'experience', label: 'Most experience' },
            { value: 'recent', label: 'Recent graduates' },
          ]}
        />
        <TagInput label="Must have skills" value={draft.skills} onChange={(v) => setDraft({ ...draft, skills: v })} suggestions={meta?.skills.map((s) => s.name) || []} placeholder="e.g. React" />
        <Chips label="Region" value={draft.regions} onChange={(v) => setDraft({ ...draft, regions: v })} options={(data?.facets.regions || []).map((r) => r.name)} />
        <Chips label="State" value={draft.states} onChange={(v) => setDraft({ ...draft, states: v })} options={(data?.facets.states || []).slice(0, 16).map((r) => r.name)} hint="Showing states with the most candidates" />
        <Select
          label="Minimum education"
          value={draft.education}
          onChange={(v) => setDraft({ ...draft, education: v })}
          placeholder="Any"
          options={[
            { value: 'diploma', label: 'Diploma' },
            { value: 'bachelor', label: "Bachelor's" },
            { value: 'master', label: "Master's" },
            { value: 'phd', label: 'PhD' },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Experience" value={draft.minYears} onChange={(v) => setDraft({ ...draft, minYears: v })} placeholder="Any" options={['1', '2', '3', '5'].map((n) => ({ value: n, label: `${n}+ years` }))} />
          <Select label="Internships" value={draft.minInternships} onChange={(v) => setDraft({ ...draft, minInternships: v })} placeholder="Any" options={['1', '2', '3'].map((n) => ({ value: n, label: `${n}+` }))} />
        </div>
        <Chips
          label="Work mode"
          multi={false}
          value={draft.workMode ? [draft.workMode] : []}
          onChange={(v) => setDraft({ ...draft, workMode: v[0] || '' })}
          options={[
            { value: 'remote', label: 'Remote' },
            { value: 'hybrid', label: 'Hybrid' },
            { value: 'onsite', label: 'On-site' },
          ]}
        />
        <Card className="!py-1">
          <Toggle checked={draft.evidence} onChange={(v) => setDraft({ ...draft, evidence: v })} label="Only with project evidence" sub="Skills backed by projects or internships" />
          <div className="h-px bg-line" />
          <Toggle checked={draft.hasCertification} onChange={(v) => setDraft({ ...draft, hasCertification: v })} label="Has a certification" />
        </Card>
      </Sheet>
    </Screen>
  );
}

// ---------------------------------------------------------------- Candidate detail
interface Detail {
  candidate: {
    id: string; fullName: string; headline?: string | null; summary?: string | null; city?: string | null; state?: string | null; region: string; avatarPath?: string | null;
    githubUrl?: string | null; linkedinUrl?: string | null; portfolioUrl?: string | null; otherLinks: { label: string; url: string }[]; resumeName: string | null; resumeText?: string | null; githubCheck?: LinkCheck | null; employmentStatus?: string | null;
    skills: { id: string; name: string; category: string; proficiency: string; years: number }[];
    education: { id: string; degree: string; specialization?: string | null; institution: string; university?: string | null; startYear?: number | null; graduationYear?: number | null; score?: string | null }[];
    projects: { id: string; title: string; description: string; technologies: string[]; startDate?: string | null; endDate?: string | null; githubUrl?: string | null; liveUrl?: string | null; demoUrl?: string | null; linkCheck?: LinkCheck | null }[];
    internships: { id: string; organization: string; role: string; kind: string; startDate?: string | null; endDate?: string | null; responsibilities?: string | null; technologies: string[] }[];
    certifications: { id: string; name: string; issuer: string; issueDate?: string | null; verificationUrl?: string | null }[];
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

export function CandidateDetail({ params }: { params: Params }) {
  const nav = useNav();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload, setData } = useApi<Detail>(`/recruiter/candidates/${params.id}`, [params.id]);
  const [tab, setTab] = useState<'evidence' | 'activity'>('evidence');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<null | 'message' | 'info_request'>(null);
  const [checking, setChecking] = useState(false);
  const [checks, setChecks] = useState<{ profile: LinkCheck | null; projects: Record<string, LinkCheck> } | null>(null);
  const [showResume, setShowResume] = useState(false);

  const addNote = async () => {
    if (!note.trim()) return;
    try {
      const r = await api.post<{ note: Detail['notes'][number] }>(`/recruiter/candidates/${params.id}/notes`, { body: note.trim() });
      setData((d) => (d ? { ...d, notes: [r.note, ...d.notes] } : d));
      setNote('');
      haptic('success');
    } catch (e) {
      toast.error('Note not saved', errMsg(e));
    }
  };
  const delNote = async (id: string) => {
    if (!(await confirm({ title: 'Delete this note?', confirm: 'Delete', danger: true }))) return;
    try {
      await api.del(`/recruiter/notes/${id}`);
      setData((d) => (d ? { ...d, notes: d.notes.filter((n) => n.id !== id) } : d));
    } catch (e) {
      toast.error('Failed', errMsg(e));
    }
  };
  const verify = async () => {
    setChecking(true);
    try {
      const r = await api.post<{ profile: LinkCheck | null; projects: Record<string, LinkCheck> }>(`/recruiter/candidates/${params.id}/verify-links`);
      setChecks(r);
      toast.success('GitHub links checked');
      reload();
    } catch (e) {
      toast.error('Check failed', errMsg(e));
    } finally {
      setChecking(false);
    }
  };

  if (loading && !data)
    return (
      <Screen title="Candidate">
        <div className="space-y-3 pt-3">
          <Skeleton className="h-56 rounded-[28px]" />
          <Skeleton className="h-32" />
          <Skeleton className="h-48" />
        </div>
      </Screen>
    );
  if (error || !data)
    return (
      <Screen title="Candidate">
        <div className="pt-4"><ErrorBox message={error || 'Not found'} onRetry={reload} /></div>
      </Screen>
    );
  const c = data.candidate;
  const elsewhere = data.placement?.placements.filter((p) => !p.byYou) || [];

  return (
    <Screen
      title={c.fullName}
      onRefresh={reload}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="!px-4" icon={<HelpCircle />} onClick={() => setMsg('info_request')}>
            Ask info
          </Button>
          <Button block icon={<MessageCircle />} onClick={() => setMsg('message')}>
            Message
          </Button>
        </div>
      }
    >
      <Reveal>
        <div className="relative mt-2 overflow-hidden rounded-[28px] bg-gradient-to-br from-blue-50 via-white to-violet-50 p-5 text-center ring-1 ring-line/70">
          <Avatar name={c.fullName} path={c.avatarPath} size={88} className="mx-auto ring-4 ring-white" />
          <h1 className="mt-3 text-[22px] font-bold tracking-tight text-ink">{c.fullName}</h1>
          {c.headline && <p className="mt-0.5 text-[14px] text-body">{c.headline}</p>}
          <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
            <Badge icon={<MapPin />}>{[c.city, c.state].filter(Boolean).join(', ') || c.region}</Badge>
            {c.experience.years > 0 && <Badge tone="violet">{c.experience.years} yrs exp</Badge>}
            <Badge tone="blue">{c.experience.internshipCount} internships</Badge>
            <PlacementChip p={data.placement} />
          </div>
          <div className="mt-3 flex justify-center gap-2">
            {c.githubUrl && <LinkBtn icon={<Github />} onClick={() => openUrl(c.githubUrl!)} />}
            {c.linkedinUrl && <LinkBtn icon={<Linkedin />} onClick={() => openUrl(c.linkedinUrl!)} />}
            {c.portfolioUrl && <LinkBtn icon={<Globe />} onClick={() => openUrl(c.portfolioUrl!)} />}
            {c.otherLinks.map((l) => (
              <LinkBtn key={l.url} icon={<ExternalLink />} onClick={() => openUrl(l.url)} />
            ))}
          </div>
          {c.githubCheck && (
            <div className="mt-2 flex justify-center">
              <CheckBadge c={c.githubCheck} />
            </div>
          )}
        </div>
      </Reveal>

      {elsewhere.length > 0 && (
        <div className="mt-3 rounded-2xl bg-warn-50 p-3.5 text-[13.5px] leading-snug text-warn">
          <b>Already placed</b> at {elsewhere.map((p) => p.company).join(', ')}. {data.placement?.openToOffers ? 'They are open to more offers.' : 'They said they are not looking for more offers.'}
        </div>
      )}

      <Segmented
        className="mt-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'evidence', label: 'Profile & evidence' },
          { value: 'activity', label: `Pipeline & notes` },
        ]}
      />

      <AnimatePresence mode="wait">
        {tab === 'evidence' ? (
          <motion.div key="ev" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
            {c.summary && (
              <Section title="About">
                <Card>
                  <p data-selectable className="text-[14.5px] leading-relaxed text-body">{c.summary}</p>
                </Card>
              </Section>
            )}
            <Section title={`Skills (${c.skills.length})`}>
              <div className="flex flex-wrap gap-1.5">
                {c.skills.map((s) => (
                  <Badge key={s.id} tone="blue">
                    {s.name} · <span className="font-medium capitalize opacity-70">{s.proficiency}</span>
                  </Badge>
                ))}
                {!c.skills.length && <p className="text-[13.5px] text-muted">No skills listed.</p>}
              </div>
            </Section>
            {data.hiddenSkills.length > 0 && (
              <Section title={<span className="flex items-center gap-2"><Sparkles className="size-5 text-violet" /> Skills shown in their work</span>}>
                <Card>
                  <div className="space-y-2.5">
                    {data.hiddenSkills.slice(0, 8).map((h) => (
                      <div key={h.skill + h.sourceId}>
                        <p className="text-[14px] font-semibold text-ink">
                          {h.skill} <span className="text-[12px] font-medium text-muted">· {h.confidence} confidence · {h.sourceTitle}</span>
                        </p>
                        <p className="line-clamp-2 text-[12.5px] italic text-muted">“{h.excerpt}”</p>
                      </div>
                    ))}
                  </div>
                </Card>
              </Section>
            )}
            <Section
              title={`Projects (${c.projects.length})`}
              action={
                <Button size="sm" variant="secondary" loading={checking} icon={<BadgeCheck />} onClick={verify}>
                  Verify GitHub
                </Button>
              }
            >
              <div className="space-y-3">
                {c.projects.map((p, i) => (
                  <Reveal key={p.id} i={i}>
                    <Card>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[15.5px] font-bold leading-snug text-ink">{p.title}</p>
                        <CheckBadge c={checks?.projects[p.id] || p.linkCheck} />
                      </div>
                      <p className="text-[12.5px] text-muted">{p.startDate ? `${fmtMonth(p.startDate)} – ${fmtMonth(p.endDate)}` : ''}</p>
                      <p data-selectable className="mt-2 whitespace-pre-line text-[13.5px] leading-snug text-body">{p.description}</p>
                      {p.technologies.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {p.technologies.map((t) => (
                            <Badge key={t}>{t}</Badge>
                          ))}
                        </div>
                      )}
                      <div className="mt-3 flex gap-2">
                        {p.githubUrl && <Button size="sm" variant="dark" icon={<Github />} onClick={() => openUrl(p.githubUrl!)}>Repo</Button>}
                        {p.liveUrl && <Button size="sm" variant="outline" icon={<ExternalLink />} onClick={() => openUrl(p.liveUrl!)}>Live</Button>}
                        {p.demoUrl && <Button size="sm" variant="outline" icon={<ExternalLink />} onClick={() => openUrl(p.demoUrl!)}>Demo</Button>}
                      </div>
                    </Card>
                  </Reveal>
                ))}
                {!c.projects.length && <p className="text-[13.5px] text-muted">No projects added.</p>}
              </div>
              {checks?.profile && (
                <div className="mt-3">
                  <CheckResult title="GitHub profile" c={checks.profile} />
                </div>
              )}
            </Section>
            {c.internships.length > 0 && (
              <Section title={`Experience (${c.internships.length})`}>
                <div className="space-y-3">
                  {c.internships.map((x, i) => (
                    <Reveal key={x.id} i={i}>
                      <Card>
                        <p className="text-[15.5px] font-bold text-ink">{x.role}</p>
                        <p className="text-[13.5px] text-body">{x.organization}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge tone="violet" className="capitalize">{x.kind}</Badge>
                          <Badge>{x.startDate ? `${fmtMonth(x.startDate)} – ${fmtMonth(x.endDate)}` : 'Dates not set'}</Badge>
                        </div>
                        {x.responsibilities && <p data-selectable className="mt-2 whitespace-pre-line text-[13.5px] leading-snug text-body">{x.responsibilities}</p>}
                      </Card>
                    </Reveal>
                  ))}
                </div>
              </Section>
            )}
            {c.education.length > 0 && (
              <Section title="Education">
                <div className="space-y-2.5">
                  {c.education.map((e) => (
                    <Card key={e.id} className="flex items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue">
                        <GraduationCap className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[15px] font-bold text-ink">
                          {e.degree}
                          {e.specialization ? ` — ${e.specialization}` : ''}
                        </p>
                        <p className="text-[13px] text-body">{e.institution}</p>
                        <p className="text-[12.5px] text-muted">
                          {e.startYear ? `${e.startYear}–` : ''}
                          {e.graduationYear}
                          {e.score ? ` · ${e.score}` : ''}
                        </p>
                      </div>
                    </Card>
                  ))}
                </div>
              </Section>
            )}
            {c.certifications.length > 0 && (
              <Section title="Certifications">
                <div className="space-y-2.5">
                  {c.certifications.map((x) => (
                    <Card key={x.id} className="flex items-center gap-3">
                      <Award className="size-6 shrink-0 text-warn" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-semibold text-ink">{x.name}</p>
                        <p className="text-[12.5px] text-muted">{x.issuer}{x.issueDate ? ` · ${fmtMonth(x.issueDate)}` : ''}</p>
                      </div>
                      {x.verificationUrl && (
                        <button onClick={() => openUrl(x.verificationUrl!)} className="text-[12.5px] font-semibold text-blue">
                          Verify
                        </button>
                      )}
                    </Card>
                  ))}
                </div>
              </Section>
            )}
            <Section title="Preferences">
              <Card>
                <div className="flex flex-wrap gap-1.5">
                  {c.preferences.workModes.map((w) => <Badge key={w} tone="blue" className="capitalize">{w}</Badge>)}
                  {c.preferences.jobTypes.map((w) => <Badge key={w}>{w}</Badge>)}
                  {c.preferences.preferredStates.map((w) => <Badge key={w} icon={<MapPin />}>{w}</Badge>)}
                  {c.preferences.openToRelocate && <Badge tone="good">Open to relocate</Badge>}
                  {!c.preferences.workModes.length && !c.preferences.jobTypes.length && !c.preferences.preferredStates.length && <span className="text-[13.5px] text-muted">No preferences set.</span>}
                </div>
              </Card>
            </Section>
            {c.resumeText && (
              <Section title="Resume">
                <Card>
                  <button onClick={() => setShowResume((s) => !s)} className="flex w-full items-center gap-2 text-left">
                    <FileText className="size-5 text-bad" />
                    <span className="flex-1 truncate text-[14.5px] font-semibold text-ink">{c.resumeName || 'Resume'}</span>
                    <ChevronDown className={cn('size-5 text-muted transition-transform', showResume && 'rotate-180')} />
                  </button>
                  {showResume && <p data-selectable className="mt-3 max-h-96 overflow-y-auto whitespace-pre-wrap text-[12.5px] leading-relaxed text-body">{c.resumeText}</p>}
                </Card>
              </Section>
            )}
          </motion.div>
        ) : (
          <motion.div key="act" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
            <Section title={`In your shortlists (${data.matches.length})`}>
              <div className="space-y-2.5">
                {data.matches.map((m) => (
                  <Card key={m.id} onClick={() => nav.push('match', { id: m.id })} className="flex items-center gap-3">
                    <span className="grad-brand flex size-12 shrink-0 flex-col items-center justify-center rounded-2xl leading-none text-white">
                      <span className="text-[17px] font-bold">{Math.round(m.score)}</span>
                      <span className="text-[9px] font-semibold opacity-80">SCORE</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-ink">{m.jobTitle}</p>
                      <p className="truncate text-[12.5px] text-muted">{m.shortlistName}{m.rank ? ` · Rank #${m.rank}` : ''}</p>
                    </div>
                    <Badge tone={statusTone(m.status)}>{STATUS_LABEL[m.status]}</Badge>
                  </Card>
                ))}
                {!data.matches.length && <p className="text-[13.5px] text-muted">Not in any of your shortlists yet. Run matching on a job to see their score.</p>}
              </div>
            </Section>
            <Section title={<span className="flex items-center gap-2"><StickyNote className="size-5 text-warn" /> Private notes</span>}>
              <div className="flex gap-2">
                <input value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNote()} placeholder="Add a note only you can see…" className="h-12 min-w-0 flex-1 rounded-2xl bg-soft px-4 text-[15px] outline-none" />
                <Button className="!h-12 !px-4" disabled={!note.trim()} onClick={addNote} aria-label="Add note">
                  <Send className="size-5" />
                </Button>
              </div>
              <div className="mt-3 space-y-2">
                <AnimatePresence initial={false}>
                  {data.notes.map((n) => (
                    <motion.div key={n.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40 }} className="flex items-start gap-2 rounded-2xl bg-warn-50/70 p-3.5">
                      <div className="min-w-0 flex-1">
                        <p data-selectable className="whitespace-pre-wrap text-[14px] text-ink">{n.body}</p>
                        <p className="mt-1 text-[11.5px] text-muted">{timeAgo(n.createdAt)}</p>
                      </div>
                      <button aria-label="Delete note" onClick={() => delNote(n.id)} className="p-1 text-muted">
                        <Trash2 className="size-4" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </Section>
            {data.history.length > 0 && (
              <Section title="Status history">
                <Card>
                  <ol className="relative ml-2 border-l-2 border-line">
                    {data.history.map((h) => (
                      <li key={h.id} className="mb-4 ml-4 last:mb-0">
                        <span className="grad-brand absolute -left-[7px] mt-1.5 size-3 rounded-full ring-4 ring-white" />
                        <p className="text-[14px] text-ink">
                          {h.from ? `${STATUS_LABEL[h.from]} → ` : ''}
                          <b>{STATUS_LABEL[h.to]}</b>
                        </p>
                        {h.note && <p className="text-[12.5px] text-muted">{h.note}</p>}
                        <p className="text-[12px] text-faint">{timeAgo(h.createdAt)}</p>
                      </li>
                    ))}
                  </ol>
                </Card>
              </Section>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <MessageSheet kind={msg} onClose={() => setMsg(null)} candidateId={c.id} candidateName={c.fullName} />
    </Screen>
  );
}

function LinkBtn({ icon, onClick }: { icon: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="tap flex size-10 items-center justify-center rounded-full bg-white text-ink shadow-sm ring-1 ring-line [&_svg]:size-[18px]">
      {icon}
    </button>
  );
}

export function MessageSheet({ kind, onClose, candidateId, candidateName }: { kind: null | 'message' | 'info_request'; onClose: () => void; candidateId: string; candidateName: string }) {
  const nav = useNav();
  const toast = useToast();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const e: Record<string, string> = {};
    if (subject.trim().length < 3) e.subject = 'Add a subject';
    if (body.trim().length < 10) e.body = 'At least 10 characters';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api.post<{ conversationId: string }>(`/recruiter/candidates/${candidateId}/message`, { kind, subject: subject.trim(), body: body.trim() });
      toast.success(kind === 'info_request' ? 'Information requested' : 'Message sent', `${candidateName} has been notified.`);
      setSubject('');
      setBody('');
      onClose();
      nav.push('thread', { id: r.conversationId });
    } catch (err) {
      toast.error('Not sent', errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={!!kind} onClose={onClose} title={kind === 'info_request' ? `Request info from ${candidateName}` : `Message ${candidateName}`} footer={<Button block loading={busy} icon={<Send />} onClick={send}>{kind === 'info_request' ? 'Send request' : 'Send message'}</Button>}>
      <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={errors.subject} placeholder={kind === 'info_request' ? 'e.g. Latest semester transcript' : 'e.g. Full Stack Developer role'} />
      <Textarea label="Message" rows={6} value={body} onChange={(e) => setBody(e.target.value)} error={errors.body} placeholder="Write your message…" />
    </Sheet>
  );
}

