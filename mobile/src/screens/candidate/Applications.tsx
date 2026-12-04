import { useState } from 'react';
import { motion } from 'framer-motion';
import { Briefcase, Building2, MessageCircle, CheckCircle2, XCircle, Circle, Globe, Linkedin, MapPin, ChevronDown, Send, FileText, Target } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { useLive } from '../../lib/realtime';
import { useNav, type Params } from '../../lib/nav';
import { cn, fmtDate, statusTone, STATUS_ORDER, timeAgo } from '../../lib/utils';
import { openUrl } from '../../lib/env';
import type { Interview, PipelineStatus } from '../../lib/types';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, Pill, Reveal, Section, Skeleton, SkeletonList } from '../../ui/core';
import { Textarea } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useToast } from '../../ui/Sheet';
import { InterviewCard } from './Home';

interface AppRow {
  id: string;
  jobTitle: string;
  employmentType: string[];
  company: string | null;
  recruiter: { id: string; name: string; designation: string | null };
  status: PipelineStatus;
  statusLabel: string;
  since: string | null;
  updatedAt: string;
}

const FILTERS: { k: string; label: string; match: (s: PipelineStatus) => boolean }[] = [
  { k: 'all', label: 'All', match: () => true },
  { k: 'active', label: 'Active', match: (s) => s !== 'selected' && s !== 'rejected' },
  { k: 'interview', label: 'Interviews', match: (s) => s.startsWith('interview') },
  { k: 'selected', label: 'Selected', match: (s) => s === 'selected' },
  { k: 'closed', label: 'Closed', match: (s) => s === 'rejected' },
];

export function ApplicationsTab() {
  const nav = useNav();
  const { data, loading, error, reload } = useApi<{ applications: AppRow[] }>('/candidate/applications');
  useLive(['notification'], () => reload());
  const [f, setF] = useState('all');
  const filter = FILTERS.find((x) => x.k === f)!;
  const list = (data?.applications || []).filter((a) => filter.match(a.status));
  return (
    <Screen title="Applications" large tabbar back={false} onRefresh={reload} subtitle="Roles where recruiters shortlisted you">
      <div className="no-scrollbar -mx-4 mb-4 mt-4 flex gap-2 overflow-x-auto px-4">
        {FILTERS.map((x) => (
          <Pill key={x.k} active={f === x.k} onClick={() => setF(x.k)}>
            {x.label}
          </Pill>
        ))}
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <SkeletonList rows={5} />
      ) : !list.length ? (
        <Empty icon={<Briefcase />} title={f === 'all' ? 'No applications yet' : 'Nothing here'} text="Keep your projects and skills up to date — recruiters shortlist candidates based on real evidence." action={<Button variant="secondary" onClick={() => nav.push('collection', { name: 'projects' })}>Add a project</Button>} />
      ) : (
        <div className="space-y-3">
          {list.map((a, i) => (
            <Reveal key={a.id} i={i}>
              <Card onClick={() => nav.push('application', { id: a.id })}>
                <div className="flex items-start gap-3">
                  <span className="grad-brand flex size-12 shrink-0 items-center justify-center rounded-2xl text-white">
                    <Building2 className="size-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-bold leading-snug text-ink">{a.jobTitle}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">
                      {a.company || 'Company'} · {a.recruiter.name}
                    </p>
                  </div>
                </div>
                <Progress status={a.status} />
                <div className="mt-3 flex items-center justify-between">
                  <Badge tone={statusTone(a.status)}>{a.statusLabel}</Badge>
                  <span className="text-[12px] text-faint">Updated {timeAgo(a.updatedAt)}</span>
                </div>
              </Card>
            </Reveal>
          ))}
        </div>
      )}
    </Screen>
  );
}

const STEPS: PipelineStatus[] = ['shortlisted', 'interview_invited', 'interview_scheduled', 'interview_completed', 'selected'];
function Progress({ status }: { status: PipelineStatus }) {
  const idx = status === 'rejected' ? -1 : Math.max(0, STEPS.indexOf(status === 'matched' ? 'shortlisted' : status));
  return (
    <div className="mt-4 flex items-center gap-1.5">
      {STEPS.map((s, i) => (
        <motion.span
          key={s}
          className={cn('h-1.5 flex-1 rounded-full', status === 'rejected' ? 'bg-bad/25' : i <= idx ? 'grad-brand' : 'bg-line')}
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.07, duration: 0.35 }}
          style={{ transformOrigin: 'left' }}
        />
      ))}
    </div>
  );
}

interface Detail {
  application: { id: string; status: PipelineStatus; statusLabel: string; updatedAt: string; history: { from: string | null; to: string; label: string; at: string }[] };
  job: { title: string; summary: string; employmentType: string[]; responsibilities: string[]; requirements: { id: string; label: string; priority: string; category: string }[]; text: string; fileName: string | null; postedAt: string | null };
  recruiter: { id: string; name: string; email: string; company: string | null; designation: string | null; phone: string | null; city: string | null; state: string | null; website: string | null; linkedinUrl: string | null; industry: string | null; about: string | null } | null;
  interviews: Interview[];
  conversationId: string | null;
  myMatch: { label: string; priority: string; category: string; status: string; satisfied: boolean; explanation: string }[];
}

export function ApplicationDetail({ params }: { params: Params }) {
  const nav = useNav();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Detail>(`/candidate/applications/${params.id}`, [params.id]);
  useLive(['notification'], () => reload());
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [showJd, setShowJd] = useState(false);

  const message = async () => {
    if (!data?.recruiter) return;
    if (data.conversationId) return nav.push('thread', { id: data.conversationId });
    setMsgOpen(true);
  };
  const send = async () => {
    if (!data?.recruiter || !msg.trim()) return;
    setSending(true);
    try {
      const r = await api.post<{ conversationId: string }>('/messages/conversations', { recruiterId: data.recruiter.id, body: msg.trim() });
      setMsgOpen(false);
      setMsg('');
      nav.push('thread', { id: r.conversationId });
    } catch (e) {
      toast.error('Not sent', errMsg(e));
    } finally {
      setSending(false);
    }
  };

  if (loading && !data)
    return (
      <Screen title="Application">
        <div className="space-y-3 pt-3">
          <Skeleton className="h-44 rounded-[26px]" />
          <Skeleton className="h-28" />
          <Skeleton className="h-40" />
        </div>
      </Screen>
    );
  if (error || !data)
    return (
      <Screen title="Application">
        <div className="pt-4">
          <ErrorBox message={error || 'Not found'} onRetry={reload} />
        </div>
      </Screen>
    );

  const { application: a, job, recruiter: r } = data;
  const met = data.myMatch.filter((m) => m.satisfied).length;
  return (
    <Screen
      title={job.title}
      onRefresh={reload}
      footer={
        r ? (
          <Button block icon={<MessageCircle />} onClick={message}>
            {data.conversationId ? 'Open chat with recruiter' : 'Message recruiter'}
          </Button>
        ) : undefined
      }
    >
      <Reveal>
        <div className="relative mt-2 overflow-hidden rounded-[26px] bg-navy p-5 text-white">
          <div className="absolute -right-12 -top-10 size-44 rounded-full bg-gradient-to-br from-blue to-violet opacity-60 blur-2xl" />
          <div className="relative">
            <Badge className="!bg-white/15 !text-white">{a.statusLabel}</Badge>
            <h1 className="mt-3 text-[23px] font-bold leading-tight">{job.title}</h1>
            <p className="mt-1 text-[14px] text-white/75">{r?.company || 'Company'} {job.employmentType.length ? `· ${job.employmentType.join(', ')}` : ''}</p>
            {job.postedAt && <p className="mt-0.5 text-[12.5px] text-white/60">Posted {fmtDate(job.postedAt)}</p>}
          </div>
        </div>
      </Reveal>

      <Section title="Progress">
        <Card>
          <ol className="space-y-0">
            {STATUS_ORDER.filter((s) => s !== 'matched' && (a.status === 'rejected' ? true : s !== 'rejected')).map((s, i, arr) => {
              const hist = a.history.find((h) => h.to === s);
              const reached = !!hist || s === a.status;
              const current = s === a.status;
              const Icon = s === 'rejected' ? XCircle : reached ? CheckCircle2 : Circle;
              return (
                <Reveal key={s} i={i}>
                  <li className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <Icon className={cn('size-6', s === 'rejected' && reached ? 'text-bad' : reached ? 'text-blue' : 'text-line')} />
                      {i < arr.length - 1 && <span className={cn('my-1 w-0.5 flex-1', reached ? 'bg-blue/40' : 'bg-line')} style={{ minHeight: 18 }} />}
                    </div>
                    <div className="pb-4">
                      <p className={cn('text-[14.5px]', current ? 'font-bold text-ink' : reached ? 'font-semibold text-ink' : 'text-faint')}>{hist?.label || labelOf(s)}</p>
                      {hist && <p className="text-[12px] text-muted">{fmtDate(hist.at)}</p>}
                    </div>
                  </li>
                </Reveal>
              );
            })}
          </ol>
        </Card>
      </Section>

      {data.interviews.length > 0 && (
        <Section title="Interviews">
          <div className="space-y-3">
            {data.interviews.map((i) => (
              <InterviewCard key={i.id} i={{ ...i, jobTitle: job.title, company: r?.company || undefined }} />
            ))}
          </div>
        </Section>
      )}

      {data.myMatch.length > 0 && (
        <Section title={<span className="flex items-center gap-2"><Target className="size-5 text-blue" /> How you matched</span>}>
          <Card>
            <p className="mb-3 text-[13.5px] text-muted">
              You meet <b className="text-ink">{met}</b> of {data.myMatch.length} requirements, based on the evidence in your profile.
            </p>
            <ul className="space-y-3">
              {data.myMatch.map((m, i) => (
                <li key={i} className="flex gap-2.5">
                  {m.satisfied ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-good" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-faint" />}
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-ink">
                      {m.label} {m.priority === 'mandatory' && <span className="text-[11px] font-bold uppercase text-bad">· must</span>}
                    </p>
                    <p className="text-[12.5px] leading-snug text-muted">{m.explanation}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}

      <Section title="About the role">
        <Card>
          {job.summary && <p className="text-[14.5px] leading-relaxed text-body">{job.summary}</p>}
          {job.responsibilities.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-[14px] font-bold text-ink">Responsibilities</p>
              <ul className="space-y-1.5">
                {job.responsibilities.map((x, i) => (
                  <li key={i} className="flex gap-2 text-[14px] leading-snug text-body">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-blue" />
                    {x}
                  </li>
                ))}
              </ul>
            </>
          )}
          {job.requirements.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-[14px] font-bold text-ink">Requirements</p>
              <div className="flex flex-wrap gap-1.5">
                {job.requirements.map((q) => (
                  <Badge key={q.id} tone={q.priority === 'mandatory' ? 'blue' : 'gray'}>
                    {q.label}
                  </Badge>
                ))}
              </div>
            </>
          )}
          {job.text && (
            <>
              <button onClick={() => setShowJd((s) => !s)} className="mt-4 flex items-center gap-1.5 text-[14px] font-semibold text-blue">
                <FileText className="size-4" /> {showJd ? 'Hide' : 'Show'} full job description <ChevronDown className={cn('size-4 transition-transform', showJd && 'rotate-180')} />
              </button>
              {showJd && (
                <motion.p data-selectable initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-body">
                  {job.text}
                </motion.p>
              )}
            </>
          )}
        </Card>
      </Section>

      {r && (
        <Section title="Recruiter">
          <Card>
            <div className="flex items-center gap-3">
              <Avatar name={r.name} size={50} />
              <div className="min-w-0">
                <p className="text-[16px] font-bold text-ink">{r.name}</p>
                <p className="truncate text-[13px] text-muted">{[r.designation, r.company].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
            {r.about && <p className="mt-3 text-[13.5px] leading-relaxed text-body">{r.about}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {(r.city || r.state) && <Badge icon={<MapPin />}>{[r.city, r.state].filter(Boolean).join(', ')}</Badge>}
              {r.industry && <Badge>{r.industry}</Badge>}
              {r.website && (
                <button onClick={() => openUrl(r.website!)}>
                  <Badge tone="blue" icon={<Globe />}>Website</Badge>
                </button>
              )}
              {r.linkedinUrl && (
                <button onClick={() => openUrl(r.linkedinUrl!)}>
                  <Badge tone="blue" icon={<Linkedin />}>LinkedIn</Badge>
                </button>
              )}
            </div>
          </Card>
        </Section>
      )}

      <Sheet open={msgOpen} onClose={() => setMsgOpen(false)} title={`Message ${r?.name || 'recruiter'}`} subtitle={job.title} footer={<Button block icon={<Send />} loading={sending} disabled={!msg.trim()} onClick={send}>Send</Button>}>
        <Textarea rows={5} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Hi! Thank you for shortlisting me. I wanted to ask…" />
      </Sheet>
    </Screen>
  );
}

const labelOf = (s: PipelineStatus) =>
  ({ matched: 'Matched', shortlisted: 'Shortlisted', interview_invited: 'Interview invited', interview_scheduled: 'Interview scheduled', interview_completed: 'Interview completed', selected: 'Selected', rejected: 'Not selected' })[s];
