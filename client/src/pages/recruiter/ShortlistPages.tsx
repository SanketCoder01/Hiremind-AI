import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ListChecks, Trash2, FileDown, GitCompareArrows, ChevronDown, Sparkles, AlertCircle, Users, FileText, Info, GraduationCap, Briefcase, Filter } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Badge, Card, EmptyState, ErrorState, PageHeader, ScoreRing, SkeletonCards, Tabs } from '../../components/ui/Feedback';
import { Button, IconButton } from '../../components/ui/Button';
import { useConfirm, useToast } from '../../components/ui/Overlay';
import { AnimatedList, PageTransition, SpotlightCard } from '../../components/fx';
import { CandidateMini, HiddenSkillsList, PipelineBadge, RequirementResultRow, SkillChips } from '../../components/shared';
import { InterviewModal, StatusActions } from './pipeline';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle } from '../../lib/hooks';
import { cn, pluralize, timeAgo } from '../../lib/utils';
import type { CandidateCardData, MatchEntry, PipelineStatus } from '../../lib/types';

interface ShortlistRow {
  id: string;
  name: string;
  jdId: string;
  jdTitle: string;
  totalScreened: number;
  eligibleCount: number;
  returned: number;
  inProgress: number;
  engine: string;
  createdAt: string;
}

export function ShortlistsPage() {
  useDocumentTitle('Candidate shortlists');
  const { data, loading, error, reload, setData } = useApi<{ shortlists: ShortlistRow[] }>('/recruiter/shortlists');
  const confirm = useConfirm();
  const toast = useToast();
  const remove = async (s: ShortlistRow) => {
    if (!(await confirm({ title: 'Delete this shortlist?', message: 'Match results, evidence records, statuses and interviews in this shortlist will be removed.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/recruiter/shortlists/${s.id}`);
      setData((d) => (d ? { shortlists: d.shortlists.filter((x) => x.id !== s.id) } : d));
      toast.success('Shortlist deleted');
    } catch (e) {
      toast.error('Could not delete', (e as ApiError).message);
    }
  };
  return (
    <PageTransition>
      <PageHeader title="Candidate shortlists" description="Each run of AI matching produces a shortlist of up to 20 candidates who meet every mandatory requirement." actions={<Button to="/recruiter/jds" icon={<ListChecks className="size-4" />}>Match a JD</Button>} />
      {loading && !data ? (
        <SkeletonCards count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.shortlists.length ? (
        <EmptyState icon={<ListChecks />} title="No shortlists yet" description="Analyze a JD, review its requirements and run AI matching." action={<Button to="/recruiter/upload">Upload a JD</Button>} />
      ) : (
        <AnimatedList className="grid gap-4 md:grid-cols-2">
          {data.shortlists.map((s) => (
            <SpotlightCard key={s.id} className="h-full rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]">
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/recruiter/shortlists/${s.id}`} className="min-w-0">
                    <p className="truncate text-[16px] font-semibold text-ink hover:text-brand-700">{s.name}</p>
                    <p className="text-[13px] text-muted">
                      JD: {s.jdTitle} · {timeAgo(s.createdAt)}
                    </p>
                  </Link>
                  <IconButton label="Delete shortlist" onClick={() => remove(s)}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[
                    ['Screened', s.totalScreened],
                    ['Shortlisted', s.returned],
                    ['In progress', s.inProgress],
                  ].map(([l, v]) => (
                    <div key={l as string} className="rounded-xl bg-mist/70 py-3">
                      <dd className="font-display text-[22px] font-semibold text-ink">{v}</dd>
                      <dt className="text-[12px] text-muted">{l}</dt>
                    </div>
                  ))}
                </dl>
                {s.eligibleCount < 20 && <p className="mt-3 text-[12.5px] text-muted">Only {pluralize(s.eligibleCount, 'candidate')} met every mandatory requirement — the list is not padded.</p>}
                <Button className="mt-4 w-full" variant="secondary" to={`/recruiter/shortlists/${s.id}`}>
                  Review shortlist
                </Button>
              </div>
            </SpotlightCard>
          ))}
        </AnimatedList>
      )}
    </PageTransition>
  );
}

type Entry = MatchEntry & {
  candidate: CandidateCardData;
  mandatory: { met: number; total: number };
  preferred: { met: number; total: number };
  missing: { label: string; priority: string }[];
  evidenceSources: string[];
};

interface ShortlistDetailData {
  shortlist: { id: string; name: string; jdId: string; jdTitle: string; totalScreened: number; eligibleCount: number; engine: string; createdAt: string; requirements: { requirements?: { label: string; priority: string }[] } };
  ranked: Entry[];
  nearMisses: Entry[];
}

export function ShortlistDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, loading, error, reload } = useApi<ShortlistDetailData>(`/recruiter/shortlists/${id}`, [id]);
  useDocumentTitle(data?.shortlist.name || 'Shortlist');
  const [tab, setTab] = useState<'ranked' | 'near'>('ranked');
  const [statusFilter, setStatusFilter] = useState<'all' | PipelineStatus>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [invite, setInvite] = useState<Entry | null>(null);
  const list = useMemo(() => {
    const src = (tab === 'ranked' ? data?.ranked : data?.nearMisses) || [];
    return statusFilter === 'all' ? src : src.filter((e) => e.status === statusFilter);
  }, [data, tab, statusFilter]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <SkeletonCards count={4} />;
  if (!data) return null;
  const s = data.shortlist;
  const toggle = (cid: string) => setSelected((x) => (x.includes(cid) ? x.filter((y) => y !== cid) : x.length >= 6 ? x : [...x, cid]));
  const reqs = s.requirements.requirements || [];

  return (
    <PageTransition>
      <PageHeader
        title={s.name}
        description={
          <span>
            {s.totalScreened} profiles screened · {s.eligibleCount} met every mandatory requirement · showing top {Math.min(20, s.eligibleCount)} ·{' '}
            <Link to={`/recruiter/jds/${s.jdId}`} className="text-brand-700 underline">
              view JD requirements
            </Link>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" icon={<FileDown className="size-4" />} to={`/recruiter/shortlists/${s.id}/report`}>
              Report (PDF)
            </Button>
            <Button variant="secondary" icon={<GitCompareArrows className="size-4" />} disabled={selected.length < 2} onClick={() => nav(`/recruiter/compare?shortlist=${s.id}&ids=${selected.join(',')}`)}>
              Compare selected ({selected.length})
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-start gap-2 rounded-xl border border-line bg-white px-4 py-3 text-[13px]">
        <Info className="mt-0.5 size-4 text-brand-600" />
        <span className="text-muted">Mandatory:</span>
        {reqs.filter((r) => r.priority === 'mandatory').map((r) => (
          <Badge key={r.label} tone="dark">
            {r.label}
          </Badge>
        ))}
        <span className="ml-2 text-muted">Preferred:</span>
        {reqs.filter((r) => r.priority === 'preferred').map((r) => (
          <Badge key={r.label} tone="info">
            {r.label}
          </Badge>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={(v) => (setTab(v), setStatusFilter('all'))}
          tabs={[
            { value: 'ranked', label: 'Shortlist', count: data.ranked.length },
            { value: 'near', label: 'Not eligible (closest)', count: data.nearMisses.length },
          ]}
        />
        {tab === 'ranked' && (
          <label className="flex items-center gap-2 text-[13px] text-muted">
            <Filter className="size-4" /> Status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="h-9 rounded-lg border border-line bg-white px-2 text-[13px] text-ink">
              <option value="all">All</option>
              {(['matched', 'shortlisted', 'interview_invited', 'interview_scheduled', 'interview_completed', 'selected', 'rejected'] as PipelineStatus[]).map((st) => (
                <option key={st} value={st}>
                  {st.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {tab === 'near' && (
        <p className="mb-4 rounded-xl bg-claim-50 px-4 py-3 text-[13.5px] text-claim-600">These candidates are missing at least one mandatory requirement, so they are never ranked in the shortlist. They are shown for transparency only.</p>
      )}
      {!list.length ? (
        <EmptyState icon={<Users />} title={tab === 'ranked' ? 'No candidates met every mandatory requirement' : 'No near misses'} description={tab === 'ranked' ? 'Consider moving some requirements from mandatory to preferred, then re-run matching.' : undefined} action={tab === 'ranked' ? <Button to={`/recruiter/jds/${s.jdId}`}>Review requirements</Button> : undefined} />
      ) : (
        <AnimatedList className="space-y-3">
          {list.map((e) => (
            <EntryCard key={e.id} e={e} shortlistId={s.id} selected={selected.includes(e.candidateId)} onToggle={() => toggle(e.candidateId)} onChanged={reload} onInvite={() => setInvite(e)} />
          ))}
        </AnimatedList>
      )}
      <InterviewModal open={!!invite} onClose={() => setInvite(null)} matchId={invite?.id} candidateName={invite?.candidate.fullName || ''} onSaved={reload} />
    </PageTransition>
  );
}

function EntryCard({ e, shortlistId, selected, onToggle, onChanged, onInvite }: { e: Entry; shortlistId: string; selected: boolean; onToggle: () => void; onChanged: () => void; onInvite: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className={cn('overflow-hidden transition-[border]', selected && 'border-brand-400 ring-2 ring-brand-100')}>
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-3">
          <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Select ${e.candidate.fullName} for comparison`} className="size-4 accent-[var(--color-brand-600)]" />
          {e.rank ? <span className="w-7 text-center font-display text-[18px] font-semibold text-muted">#{e.rank}</span> : <AlertCircle className="size-5 text-miss-600" />}
          <ScoreRing value={e.score} size={56} stroke={5} label="Match score" />
        </div>
        <div className="min-w-0 flex-1">
          <CandidateMini c={e.candidate} to={`/recruiter/candidates/${e.candidateId}?match=${e.id}`} />
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
            {e.candidate.education && (
              <span className="inline-flex items-center gap-1">
                <GraduationCap className="size-3.5" /> {e.candidate.education}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Briefcase className="size-3.5" /> {e.candidate.experienceYears ?? 0} yr · {pluralize(e.candidate.internships, 'internship')} · {pluralize(e.candidate.projects, 'project')}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center text-[12px] lg:w-56">
          <div className={cn('rounded-lg px-2 py-1.5', e.mandatory.met === e.mandatory.total ? 'bg-brand-50 text-brand-800' : 'bg-miss-50 text-miss-600')}>
            <p className="font-display text-[16px] font-semibold">
              {e.mandatory.met}/{e.mandatory.total}
            </p>
            mandatory
          </div>
          <div className="rounded-lg bg-mist px-2 py-1.5 text-body">
            <p className="font-display text-[16px] font-semibold">
              {e.preferred.met}/{e.preferred.total}
            </p>
            preferred
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end">
          <PipelineBadge status={e.status} />
          <StatusActions compact matchId={e.id} status={e.status} candidateName={e.candidate.fullName} onChanged={onChanged} onInvite={onInvite} placement={e.candidate.placement} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-mist/40 px-5 py-2.5">
        <p className="min-w-0 flex-1 text-[13px] text-body">{e.explanation}</p>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700">
          {open ? 'Hide' : 'Show'} evidence <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="grid gap-5 border-t border-line p-5 lg:grid-cols-[1.4fr_1fr]">
              <div className="space-y-2">
                <p className="text-[13px] font-medium text-ink">Requirement-by-requirement evidence</p>
                {e.requirements.map((r) => (
                  <RequirementResultRow key={r.requirementId} r={r} />
                ))}
              </div>
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-[13px] font-medium text-ink">Score breakdown</p>
                  <ul className="space-y-2">
                    {e.breakdown.map((b) => (
                      <li key={b.key}>
                        <div className="flex justify-between text-[12.5px]">
                          <span className="text-body">
                            {b.label} <span className="text-muted">({b.weight}%)</span>
                          </span>
                          <span className="font-medium tabular-nums text-ink">{b.points.toFixed(1)}</span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-mist-2">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${b.value * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                {e.missing.length > 0 && (
                  <div>
                    <p className="mb-2 text-[13px] font-medium text-ink">Missing requirements</p>
                    <div className="flex flex-wrap gap-1.5">
                      {e.missing.map((m) => (
                        <Badge key={m.label} tone={m.priority === 'mandatory' ? 'miss' : 'claim'}>
                          {m.label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-ink">
                    <Sparkles className="size-4 text-brand-600" /> Hidden skills
                  </p>
                  <HiddenSkillsList items={e.hiddenSkills} compact />
                </div>
                <div>
                  <p className="mb-2 text-[13px] font-medium text-ink">Listed skills</p>
                  <SkillChips skills={e.candidate.skills} />
                </div>
                <Button variant="secondary" size="sm" icon={<FileText className="size-3.5" />} to={`/recruiter/candidates/${e.candidateId}?match=${e.id}`}>
                  Open full profile
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
