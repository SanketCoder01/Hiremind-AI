import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ListChecks, Trash2, GitCompare, CheckCircle2, XCircle, AlertCircle, HelpCircle, ChevronDown, CalendarPlus, UserCheck, PartyPopper, RotateCcw, User, MessageCircle, Sparkles, Github, Video, Phone, MapPin, Star, Medal, Check } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { emitRefresh, useNav, useRefreshOn, type Params } from '../../lib/nav';
import { cn, fmtDate, nextStatuses, STATUS_LABEL, statusTone, timeAgo, today } from '../../lib/utils';
import { haptic, openUrl } from '../../lib/env';
import type { CandidateCardData, Interview, MatchEntry, PipelineStatus, PlacementInfo, ReqStatus } from '../../lib/types';
import { Avatar, Badge, Bar, Button, Card, Empty, ErrorBox, Pill, Reveal, Ring, Section, Skeleton, SkeletonList } from '../../ui/core';
import { Chips, Input, Segmented, Select, Textarea } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useConfirm, useToast } from '../../ui/Sheet';
import { PlacementChip } from './Candidates';
import { InterviewCard } from '../candidate/Home';

type Entry = MatchEntry & { candidate: CandidateCardData; mandatory: { met: number; total: number }; preferred: { met: number; total: number }; missing: { label: string; priority: string }[]; evidenceSources: string[] };
interface ShortlistData {
  shortlist: { id: string; name: string; jdId: string; jdTitle: string; totalScreened: number; eligibleCount: number; createdAt: string };
  ranked: Entry[];
  nearMisses: Entry[];
}

const MEDAL = ['#e0a50b', '#9aa3b5', '#c27a46'];

export function ShortlistDetail({ params }: { params: Params }) {
  const nav = useNav();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<ShortlistData>(`/recruiter/shortlists/${params.id}`, [params.id]);
  useRefreshOn('pipeline', reload);
  const [tab, setTab] = useState<'ranked' | 'near'>('ranked');
  const [status, setStatus] = useState<'all' | PipelineStatus>('all');
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<string[]>([]);

  const remove = async () => {
    if (!(await confirm({ title: 'Delete this shortlist?', text: 'Pipeline statuses and interviews for it are removed.', confirm: 'Delete', danger: true }))) return;
    try {
      await api.del(`/recruiter/shortlists/${params.id}`);
      emitRefresh('shortlists');
      toast.success('Shortlist deleted');
      nav.pop();
    } catch (e) {
      toast.error('Could not delete', errMsg(e));
    }
  };

  const list = (tab === 'ranked' ? data?.ranked : data?.nearMisses)?.filter((e) => status === 'all' || e.status === status) || [];
  const statuses = Array.from(new Set((data?.ranked || []).map((e) => e.status)));

  return (
    <Screen
      title={data?.shortlist.jdTitle || 'Shortlist'}
      onRefresh={reload}
      right={
        <button aria-label="Delete shortlist" onClick={remove} className="tap mr-1 flex size-10 items-center justify-center text-bad">
          <Trash2 className="size-5" />
        </button>
      }
      footer={
        selecting ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setSelecting(false); setSel([]); }}>
              Cancel
            </Button>
            <Button block disabled={sel.length < 2} icon={<GitCompare />} onClick={() => nav.push('compare', { ids: sel, shortlistId: params.id })}>
              Compare {sel.length || ''}
            </Button>
          </div>
        ) : data?.ranked.length && data.ranked.length > 1 ? (
          <Button block variant="secondary" icon={<GitCompare />} onClick={() => setSelecting(true)}>
            Select candidates to compare
          </Button>
        ) : undefined
      }
    >
      {error && <div className="pt-3"><ErrorBox message={error} onRetry={reload} /></div>}
      {loading && !data ? (
        <div className="space-y-3 pt-3">
          <Skeleton className="h-36 rounded-[26px]" />
          <SkeletonList />
        </div>
      ) : data ? (
        <>
          <Reveal>
            <div className="relative mt-2 overflow-hidden rounded-[26px] bg-navy p-5 text-white">
              <div className="absolute -right-12 -top-10 size-44 rounded-full bg-gradient-to-br from-blue to-violet opacity-60 blur-2xl" />
              <p className="relative text-[13px] text-white/70">{data.shortlist.name} · {fmtDate(data.shortlist.createdAt)}</p>
              <div className="relative mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  { v: data.shortlist.totalScreened, l: 'Screened' },
                  { v: data.shortlist.eligibleCount, l: 'Eligible' },
                  { v: data.ranked.length, l: 'Top ranked' },
                ].map((x) => (
                  <div key={x.l} className="rounded-2xl bg-white/10 py-2.5">
                    <p className="text-[21px] font-bold">{x.v}</p>
                    <p className="text-[11px] text-white/70">{x.l}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Segmented
            className="mt-4"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'ranked', label: `Ranked (${data.ranked.length})` },
              { value: 'near', label: `Near misses (${data.nearMisses.length})` },
            ]}
          />
          {tab === 'ranked' && statuses.length > 1 && (
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
              <Pill active={status === 'all'} onClick={() => setStatus('all')}>All</Pill>
              {statuses.map((s) => (
                <Pill key={s} active={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</Pill>
              ))}
            </div>
          )}
          {tab === 'near' && <p className="mt-3 text-[12.5px] text-muted">These candidates missed at least one must-have requirement. Shown so you don't overlook close fits.</p>}
          <div className="mt-3 space-y-3">
            {!list.length ? (
              <Empty icon={<ListChecks />} title={tab === 'ranked' ? 'No eligible candidates' : 'No near misses'} text={tab === 'ranked' ? 'Nobody met every must-have. Check near misses, or relax a requirement.' : undefined} />
            ) : (
              list.map((e, i) => {
                const picked = sel.includes(e.candidateId);
                return (
                  <Reveal key={e.id} i={i}>
                    <Card
                      onClick={() => {
                        if (selecting) {
                          haptic('light');
                          setSel((s) => (picked ? s.filter((x) => x !== e.candidateId) : s.length < 6 ? [...s, e.candidateId] : s));
                        } else nav.push('match', { id: e.id });
                      }}
                      className={cn(picked && '!border-blue ring-2 ring-blue/30')}
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <Avatar name={e.candidate.fullName} path={e.candidate.avatarPath} size={50} />
                          {tab === 'ranked' && e.rank && e.rank <= 3 && (
                            <span className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full text-white ring-2 ring-white" style={{ background: MEDAL[e.rank - 1] }}>
                              <Medal className="size-3.5" />
                            </span>
                          )}
                          {selecting && (
                            <span className={cn('absolute -left-1 -top-1 flex size-6 items-center justify-center rounded-full ring-2 ring-white', picked ? 'bg-blue text-white' : 'bg-line')}>{picked && <Check className="size-3.5" strokeWidth={3} />}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15.5px] font-bold text-ink">
                            {e.rank ? <span className="text-muted">#{e.rank} </span> : null}
                            {e.candidate.fullName}
                          </p>
                          <p className="truncate text-[12.5px] text-muted">{e.candidate.education || e.candidate.headline || e.candidate.region}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            <Badge tone={e.mandatory.met === e.mandatory.total ? 'good' : 'bad'}>Must {e.mandatory.met}/{e.mandatory.total}</Badge>
                            {e.preferred.total > 0 && <Badge tone="blue">Pref {e.preferred.met}/{e.preferred.total}</Badge>}
                            <PlacementChip p={e.candidate.placement} />
                          </div>
                        </div>
                        <Ring value={e.score} size={56} stroke={5} id={`s${e.id}`}>
                          <span className="text-[15px] font-bold text-ink">{Math.round(e.score)}</span>
                        </Ring>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <Badge tone={statusTone(e.status)}>{STATUS_LABEL[e.status]}</Badge>
                        {e.missing.length > 0 && <span className="truncate pl-2 text-[12px] text-muted">Missing: {e.missing.slice(0, 2).map((m) => m.label).join(', ')}</span>}
                      </div>
                    </Card>
                  </Reveal>
                );
              })
            )}
          </div>
        </>
      ) : null}
    </Screen>
  );
}

// ---------------------------------------------------------------- Match detail
interface MatchData {
  match: MatchEntry & { candidateName: string; jdId: string; jobTitle: string };
  history: { id: string; from: string | null; to: string; note: string | null; createdAt: string }[];
  interviews: (Interview & { feedback?: string | null; rating?: number | null })[];
}
const REQ_ICON: Record<ReqStatus, { icon: React.ReactNode; tone: string; label: string }> = {
  demonstrated: { icon: <CheckCircle2 />, tone: 'text-good', label: 'Demonstrated' },
  met: { icon: <CheckCircle2 />, tone: 'text-good', label: 'Met' },
  claimed: { icon: <AlertCircle />, tone: 'text-warn', label: 'Claimed only' },
  related: { icon: <AlertCircle />, tone: 'text-warn', label: 'Related skill' },
  partial: { icon: <AlertCircle />, tone: 'text-warn', label: 'Partial' },
  review: { icon: <HelpCircle />, tone: 'text-blue', label: 'Needs review' },
  unmet: { icon: <XCircle />, tone: 'text-bad', label: 'Not met' },
};
const STATUS_COPY: Partial<Record<PipelineStatus, string>> = {
  shortlisted: 'The candidate will be notified that they have been shortlisted.',
  interview_completed: 'Marks the interview as completed and notifies the candidate.',
  selected: 'Final decision. The candidate gets a “Congratulations, you have been selected” notification and email.',
  rejected: 'The candidate will be told you are not moving forward. You can re-open them later.',
};

export function MatchDetail({ params }: { params: Params }) {
  const nav = useNav();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<MatchData>(`/recruiter/matches/${params.id}`, [params.id]);
  const cand = useApi<{ placement?: PlacementInfo }>(data ? `/recruiter/candidates/${data.match.candidateId}` : null, [data?.match.candidateId]);
  const [openReq, setOpenReq] = useState<string | null>(null);
  const [actions, setActions] = useState(false);
  const [interview, setInterview] = useState<{ open: boolean; existing?: Interview | null }>({ open: false });
  const [feedbackFor, setFeedbackFor] = useState<MatchData['interviews'][number] | null>(null);
  const [busy, setBusy] = useState(false);

  const m = data?.match;
  const change = async (to: PipelineStatus) => {
    if (!m) return;
    setActions(false);
    const placement = cand.data?.placement;
    const elsewhere = placement?.placed ? placement.placements.filter((p) => !p.byYou) : [];
    if (elsewhere.length && to !== 'rejected') {
      const where = elsewhere.map((p) => p.company).join(', ');
      const ok = await confirm({
        title: `${m.candidateName} is already placed`,
        text: placement!.openToOffers ? `Selected by ${where}, but open to more offers. Try to make an offer?` : `Selected by ${where} and not looking for more offers. You can still try, but they may decline.`,
        confirm: 'Try to make an offer',
      });
      if (!ok) return;
    }
    if (to === 'interview_invited') return setInterview({ open: true });
    if (!(await confirm({ title: `${STATUS_LABEL[to]}: ${m.candidateName}?`, text: STATUS_COPY[to] || 'The candidate will be notified of this change.', confirm: STATUS_LABEL[to], danger: to === 'rejected' }))) return;
    setBusy(true);
    try {
      await api.post(`/recruiter/matches/${m.id}/status`, { status: to });
      haptic('success');
      toast.success(`${m.candidateName}: ${STATUS_LABEL[to]}`, to === 'selected' ? '🎉 Congratulations sent!' : 'Candidate notified in real time.');
      await reload();
      emitRefresh('pipeline');
    } catch (e) {
      toast.error('Status not changed', errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data)
    return (
      <Screen title="Match">
        <div className="space-y-3 pt-3">
          <Skeleton className="h-52 rounded-[26px]" />
          <Skeleton className="h-40" />
        </div>
      </Screen>
    );
  if (error || !m || !data)
    return (
      <Screen title="Match">
        <div className="pt-4"><ErrorBox message={error || 'Not found'} onRetry={reload} /></div>
      </Screen>
    );

  const options = nextStatuses(m.status).filter((s) => s !== 'interview_scheduled');
  const primary: PipelineStatus | null = m.status === 'matched' ? 'shortlisted' : m.status === 'shortlisted' ? 'interview_invited' : m.status === 'interview_completed' ? 'selected' : m.status === 'rejected' ? 'shortlisted' : null;
  const icon = (s: PipelineStatus) => (s === 'shortlisted' ? (m.status === 'rejected' ? <RotateCcw /> : <UserCheck />) : s === 'interview_invited' ? <CalendarPlus /> : s === 'selected' ? <PartyPopper /> : s === 'rejected' ? <XCircle /> : <CheckCircle2 />);
  const label = (s: PipelineStatus) => (s === 'interview_invited' ? 'Invite for interview' : m.status === 'rejected' && s === 'shortlisted' ? 'Re-open (shortlist)' : STATUS_LABEL[s]);
  const mand = m.requirements.filter((r) => r.priority === 'mandatory');
  const mandMet = mand.filter((r) => r.satisfied).length;
  const active = data.interviews.find((i) => i.status === 'invited' || i.status === 'scheduled');

  return (
    <Screen
      title={m.candidateName}
      onRefresh={reload}
      footer={
        options.length ? (
          <div className="flex gap-2">
            {primary && (
              <Button block loading={busy} icon={icon(primary)} onClick={() => change(primary)}>
                {label(primary)}
              </Button>
            )}
            <Button variant={primary ? 'secondary' : 'primary'} block={!primary} className={primary ? '!px-4' : ''} onClick={() => setActions(true)} aria-label="More actions">
              {!primary && 'Update status'} <ChevronDown className="size-5" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2 py-2 text-[14px] font-semibold text-good">
            <CheckCircle2 className="size-5" /> Final decision made
          </div>
        )
      }
    >
      <Reveal>
        <div className="relative mt-2 overflow-hidden rounded-[26px] bg-gradient-to-br from-blue-50 via-white to-violet-50 p-5 ring-1 ring-line/70">
          <div className="flex items-center gap-4">
            <Ring value={m.score} size={96} stroke={8} id="match">
              <div className="text-center leading-none">
                <p className="text-[26px] font-bold text-ink">{Math.round(m.score)}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-muted">SCORE</p>
              </div>
            </Ring>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-medium text-muted">{m.jobTitle}</p>
              <p className="text-[20px] font-bold leading-tight text-ink">{m.candidateName}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.rank && <Badge tone="navy">Rank #{m.rank}</Badge>}
                <Badge tone={m.eligible ? 'good' : 'bad'}>{m.eligible ? 'Eligible' : 'Near miss'}</Badge>
                <Badge tone={statusTone(m.status)}>{STATUS_LABEL[m.status]}</Badge>
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button size="sm" variant="outline" icon={<User />} onClick={() => nav.push('candidate', { id: m.candidateId })}>
              Full profile
            </Button>
            <Button size="sm" variant="outline" icon={<MessageCircle />} onClick={() => nav.push('candidate', { id: m.candidateId })}>
              Message
            </Button>
          </div>
        </div>
      </Reveal>

      {m.explanation && (
        <Section title="Why this score">
          <Card>
            <p data-selectable className="whitespace-pre-line text-[14px] leading-relaxed text-body">{m.explanation}</p>
          </Card>
        </Section>
      )}

      <Section title="Score breakdown">
        <Card>
          <div className="space-y-3.5">
            {m.breakdown.map((b) => (
              <div key={b.key}>
                <div className="mb-1 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-body">{b.label} <span className="text-faint">· {b.weight}%</span></span>
                  <span className="font-bold text-ink">{b.points.toFixed(1)} pts</span>
                </div>
                <Bar value={b.value} max={1} />
              </div>
            ))}
          </div>
        </Card>
      </Section>

      <Section title={`Requirements · must-haves ${mandMet}/${mand.length}`}>
        <div className="space-y-2">
          {m.requirements.map((r) => {
            const ic = REQ_ICON[r.status] || REQ_ICON.review;
            const open = openReq === r.requirementId;
            return (
              <motion.div key={r.requirementId} layout className="overflow-hidden rounded-2xl border border-line/70 bg-white shadow-sm">
                <button onClick={() => setOpenReq(open ? null : r.requirementId)} className="flex w-full items-start gap-3 p-3.5 text-left">
                  <span className={cn('mt-0.5 [&_svg]:size-5', ic.tone)}>{ic.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-semibold leading-snug text-ink">
                      {r.label} {r.priority === 'mandatory' && <span className="text-[10.5px] font-bold uppercase text-bad">must</span>}
                    </span>
                    <span className={cn('text-[12px] font-semibold', ic.tone)}>{ic.label}</span>
                    {r.evidence.length > 0 && <span className="text-[12px] text-muted"> · {r.evidence.length} evidence</span>}
                  </span>
                  <ChevronDown className={cn('mt-0.5 size-5 text-faint transition-transform', open && 'rotate-180')} />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                      <div className="border-t border-line/60 px-3.5 pb-3.5 pt-3">
                        <p className="text-[13px] leading-snug text-body">{r.explanation}</p>
                        {r.evidence.map((ev, i) => (
                          <div key={i} className="mt-2.5 rounded-xl bg-soft p-3">
                            <p className="text-[12.5px] font-semibold capitalize text-ink">
                              {ev.sourceType}: {ev.sourceTitle} {ev.inferred && <span className="font-medium normal-case text-violet">· inferred</span>}
                            </p>
                            <p className="mt-1 text-[12.5px] italic leading-snug text-muted">“{ev.excerpt}”</p>
                            {ev.linkUrl && (
                              <button onClick={() => openUrl(ev.linkUrl!)} className="mt-1.5 flex items-center gap-1 text-[12px] font-semibold text-blue">
                                <Github className="size-3.5" /> Open link
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </Section>

      {m.hiddenSkills.length > 0 && (
        <Section title={<span className="flex items-center gap-2"><Sparkles className="size-5 text-violet" /> Hidden skills</span>}>
          <Card>
            <div className="flex flex-wrap gap-1.5">
              {m.hiddenSkills.map((h) => (
                <Badge key={h.skill + h.sourceId} tone="violet">{h.skill}</Badge>
              ))}
            </div>
            <p className="mt-2 text-[12.5px] text-muted">Found in projects/internships but not listed as skills.</p>
          </Card>
        </Section>
      )}

      <Section title="Interviews" action={active ? <button onClick={() => setInterview({ open: true, existing: active })} className="text-[13.5px] font-semibold text-blue">Reschedule</button> : undefined}>
        {data.interviews.length ? (
          <div className="space-y-3">
            {data.interviews.map((i) => (
              <div key={i.id}>
                <InterviewCard i={{ ...i, jobTitle: m.jobTitle, company: m.candidateName }} />
                {(i.status === 'completed' || i.status === 'scheduled') && (
                  <button onClick={() => setFeedbackFor(i)} className="mt-2 flex items-center gap-1.5 px-1 text-[13px] font-semibold text-blue">
                    <Star className="size-4" /> {i.feedback ? `Feedback: ${'★'.repeat(i.rating || 0)} ${i.feedback.slice(0, 40)}` : 'Add interview feedback'}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[13.5px] text-muted">No interview yet. Use “Invite for interview” below.</p>
        )}
      </Section>

      {data.history.length > 0 && (
        <Section title="History">
          <Card>
            <ol className="relative ml-2 border-l-2 border-line">
              {data.history.map((h) => (
                <li key={h.id} className="mb-4 ml-4 last:mb-0">
                  <span className="grad-brand absolute -left-[7px] mt-1.5 size-3 rounded-full ring-4 ring-white" />
                  <p className="text-[14px] text-ink">{STATUS_LABEL[h.to as PipelineStatus] || h.to}</p>
                  <p className="text-[12px] text-faint">{timeAgo(h.createdAt)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </Section>
      )}

      <Sheet open={actions} onClose={() => setActions(false)} title="Update status" subtitle={`Currently: ${STATUS_LABEL[m.status]}`}>
        <div className="space-y-2">
          {options.map((s) => (
            <button key={s} onClick={() => change(s)} className={cn('tap flex w-full items-center gap-3 rounded-2xl border border-line p-4 text-left text-[15px] font-semibold [&_svg]:size-5', s === 'rejected' ? 'text-bad' : 'text-ink')}>
              {icon(s)} {s === 'interview_invited' ? 'Invite for interview' : m.status === 'rejected' && s === 'shortlisted' ? 'Re-open (shortlist)' : `Mark as ${STATUS_LABEL[s].toLowerCase()}`}
            </button>
          ))}
        </div>
      </Sheet>
      <InterviewSheet
        open={interview.open}
        existing={interview.existing}
        matchId={m.id}
        candidateName={m.candidateName}
        onClose={() => setInterview({ open: false })}
        onSaved={() => {
          reload();
          emitRefresh('pipeline');
        }}
      />
      <FeedbackSheet interview={feedbackFor} onClose={() => setFeedbackFor(null)} onSaved={reload} />
    </Screen>
  );
}

export function InterviewSheet({ open, onClose, matchId, candidateName, existing, onSaved }: { open: boolean; onClose: () => void; matchId?: string; candidateName: string; existing?: Interview | null; onSaved: () => void }) {
  const toast = useToast();
  const blank = { date: '', time: '', durationMin: '45', mode: 'video', meetingLink: '', location: '', message: '' };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(existing ? { date: existing.date || '', time: existing.time || '', durationMin: String(existing.durationMin || 45), mode: existing.mode, meetingLink: existing.meetingLink || '', location: existing.location || '', message: '' } : blank);
  }, [open, existing]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    const er: Record<string, string> = {};
    if ((f.date && !f.time) || (!f.date && f.time)) er[f.date ? 'time' : 'date'] = 'Set both date and time, or leave both empty to send an invite only';
    if (f.date && f.date < today()) er.date = 'Pick a future date';
    if (f.mode === 'video' && f.meetingLink && !/^https?:\/\//.test(f.meetingLink)) er.meetingLink = 'Full link starting with https://';
    if (f.mode === 'onsite' && f.date && !f.location.trim()) er.location = 'Add the interview address';
    setErrors(er);
    if (Object.keys(er).length) return haptic('warning');
    setBusy(true);
    try {
      if (existing) await api.patch(`/recruiter/interviews/${existing.id}`, { date: f.date, time: f.time, durationMin: Number(f.durationMin), mode: f.mode, meetingLink: f.meetingLink, location: f.location });
      else await api.post('/recruiter/interviews', { matchId, ...f, durationMin: Number(f.durationMin) });
      toast.success(existing ? 'Interview updated' : f.date ? 'Interview scheduled' : 'Interview invitation sent', `${candidateName} has been notified.`);
      onSaved();
      onClose();
    } catch (e) {
      setErrors((e as { fields?: Record<string, string> }).fields || {});
      toast.error('Could not save interview', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} full title={existing ? 'Reschedule interview' : 'Invite for interview'} subtitle={candidateName} footer={<Button block loading={busy} icon={<CalendarPlus />} onClick={submit}>{existing ? 'Save changes' : f.date ? 'Schedule interview' : 'Send invitation'}</Button>}>
      <Chips
        label="Mode"
        multi={false}
        value={[f.mode]}
        onChange={(v) => v[0] && setF({ ...f, mode: v[0] })}
        options={[
          { value: 'video', label: '🎥 Video call' },
          { value: 'phone', label: '📞 Phone' },
          { value: 'onsite', label: '🏢 On-site' },
        ]}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Date" type="date" min={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} error={errors.date} />
        <Input label="Time" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} error={errors.time} />
      </div>
      <Select label="Duration" value={f.durationMin} onChange={(v) => setF({ ...f, durationMin: v })} options={['15', '30', '45', '60', '90', '120'].map((n) => ({ value: n, label: `${n} minutes` }))} />
      {f.mode === 'video' && <Input label="Meeting link" type="url" autoCapitalize="none" icon={<Video />} value={f.meetingLink} onChange={(e) => setF({ ...f, meetingLink: e.target.value })} error={errors.meetingLink} placeholder="https://meet.google.com/…" />}
      {f.mode === 'onsite' && <Input label="Address" icon={<MapPin />} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} error={errors.location} />}
      {f.mode === 'phone' && <p className="mb-4 flex items-center gap-2 rounded-2xl bg-soft p-3 text-[13px] text-body"><Phone className="size-4" /> You'll call the candidate at the scheduled time.</p>}
      {!existing && <Textarea label="Message to candidate (optional)" rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}
      <p className="text-[12.5px] text-muted">Leave date and time empty to send an invitation only; you can schedule later.</p>
    </Sheet>
  );
}

function FeedbackSheet({ interview, onClose, onSaved }: { interview: { id: string; feedback?: string | null; rating?: number | null } | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [rating, setRating] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (interview) {
      setText(interview.feedback || '');
      setRating(interview.rating || 0);
    }
  }, [interview]);
  const save = async () => {
    if (!interview) return;
    setBusy(true);
    try {
      await api.patch(`/recruiter/interviews/${interview.id}`, { feedback: text, rating: rating || null });
      toast.success('Feedback saved');
      onSaved();
      onClose();
    } catch (e) {
      toast.error('Could not save', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={!!interview} onClose={onClose} title="Interview feedback" footer={<Button block loading={busy} onClick={save}>Save feedback</Button>}>
      <p className="mb-2 text-[13.5px] font-semibold text-ink">Rating</p>
      <div className="mb-5 flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.button key={n} whileTap={{ scale: 0.8 }} onClick={() => { haptic('light'); setRating(n === rating ? 0 : n); }} aria-label={`${n} stars`}>
            <Star className={cn('size-9', n <= rating ? 'fill-warn text-warn' : 'text-line')} />
          </motion.button>
        ))}
      </div>
      <Textarea label="Notes (private)" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Strengths, concerns, next steps…" />
    </Sheet>
  );
}
