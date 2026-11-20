import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Briefcase, Building2, Mail, Phone, Globe, Linkedin, MapPin, MessagesSquare, Download, CalendarClock, Video, CalendarPlus, CheckCircle2, Circle, XCircle,
  FileText, ListChecks, UserRound, ArrowLeft, Send, Sparkles, Clock,
} from 'lucide-react';
import { Avatar, Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, Skeleton, SkeletonCards } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Field';
import { Modal, useToast } from '../../components/ui/Overlay';
import { PageTransition } from '../../components/fx';
import { InView } from '../../components/fx/interactive';
import { PipelineBadge, PriorityBadge, ReqStatusBadge } from '../../components/shared';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle } from '../../lib/hooks';
import { useLiveEvent } from '../../lib/realtime';
import { cn, modeLabel, timeAgo } from '../../lib/utils';
import type { Interview, PipelineStatus } from '../../lib/types';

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
  history: { status: string; label: string; at: string }[];
}

export function ApplicationsPage() {
  useDocumentTitle('My applications');
  const { data, loading, error, reload } = useApi<{ applications: AppRow[] }>('/candidate/applications');
  useLiveEvent(['notification'], () => reload());
  return (
    <PageTransition>
      <PageHeader title="My applications" description="Roles where a recruiter has shortlisted you. Open one to see the job description, the recruiter’s details and your interview." />
      {loading && !data ? (
        <SkeletonCards count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.applications.length ? (
        <EmptyState
          icon={<Briefcase />}
          title="No applications yet"
          description="When a recruiter shortlists you for a role, it appears here with the full job description and their contact details. Strong projects and internships help you get discovered."
          action={<Button to="/candidate/projects">Add a project</Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.applications.map((a) => (
            <Link key={a.id} to={`/candidate/applications/${a.id}`} className="tl-card-in tl-lift block rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 font-display text-[16px] font-semibold text-brand-800">{(a.company || a.recruiter.name || '?')[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold text-ink">{a.jobTitle}</p>
                  <p className="truncate text-[13.5px] text-body">{a.company || 'Company not set'}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    Recruiter: {a.recruiter.name}
                    {a.recruiter.designation ? ` · ${a.recruiter.designation}` : ''}
                  </p>
                </div>
                <PipelineBadge status={a.status} />
              </div>
              <StatusTrack status={a.status} compact />
              <p className="mt-3 text-[12.5px] text-muted">Updated {timeAgo(a.updatedAt)}</p>
            </Link>
          ))}
        </div>
      )}
    </PageTransition>
  );
}

const TRACK: { key: PipelineStatus; label: string }[] = [
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'interview_invited', label: 'Invited' },
  { key: 'interview_scheduled', label: 'Scheduled' },
  { key: 'interview_completed', label: 'Interviewed' },
  { key: 'selected', label: 'Decision' },
];

/** Progress track of the hiring stages. */
function StatusTrack({ status, compact }: { status: PipelineStatus; compact?: boolean }) {
  const rejected = status === 'rejected';
  const idx = rejected ? -1 : status === 'selected' ? 4 : TRACK.findIndex((t) => t.key === status);
  return (
    <ol className={cn('mt-4 flex items-center', compact ? 'gap-1' : 'gap-2')} aria-label={`Current stage: ${status.replace(/_/g, ' ')}`}>
      {TRACK.map((t, i) => {
        const done = !rejected && i <= idx;
        const last = i === TRACK.length - 1;
        return (
          <li key={t.key} className={cn('flex items-center', !last && 'flex-1')}>
            <span className="flex flex-col items-center gap-1">
              <span className={cn('flex items-center justify-center rounded-full transition-colors duration-500', compact ? 'size-5' : 'size-8', done ? 'bg-brand-600 text-white' : rejected && last ? 'bg-miss-50 text-miss-600' : 'bg-mist-2 text-muted')}>
                {done ? <CheckCircle2 className={compact ? 'size-3' : 'size-4'} /> : rejected && last ? <XCircle className={compact ? 'size-3' : 'size-4'} /> : <Circle className={compact ? 'size-2.5' : 'size-3'} />}
              </span>
              {!compact && <span className={cn('text-[11.5px]', done ? 'text-ink' : 'text-muted')}>{last ? (status === 'selected' ? 'Selected' : rejected ? 'Not selected' : t.label) : t.label}</span>}
            </span>
            {!last && <span className={cn('mx-1 h-0.5 flex-1 rounded-full transition-colors duration-500', !rejected && i < idx ? 'bg-brand-500' : 'bg-mist-2', !compact && 'mb-5')} />}
          </li>
        );
      })}
    </ol>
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

function Contact({ icon, label, href, children }: { icon: ReactNode; label: string; href?: string | null; children: ReactNode }) {
  if (!children) return null;
  const inner = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 [&_svg]:size-4">{icon}</span>
      <span className="min-w-0">
        <span className="block text-[11.5px] text-muted">{label}</span>
        <span className="block truncate text-[14px] text-ink">{children}</span>
      </span>
    </>
  );
  return href ? (
    <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer noopener" className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-mist">
      {inner}
    </a>
  ) : (
    <div className="flex items-center gap-3 p-2">{inner}</div>
  );
}

/** Downloadable calendar invite for a scheduled interview. */
function icsFor(i: Interview, title: string, company?: string | null) {
  if (!i.date || !i.time) return null;
  const start = new Date(`${i.date}T${i.time}:00`);
  const end = new Date(start.getTime() + (i.durationMin || 45) * 60000);
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hiremind//Interview//EN', 'BEGIN:VEVENT', `UID:${i.id}@hiremind`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(end)}`,
    `SUMMARY:Interview — ${title}${company ? ` (${company})` : ''}`, `DESCRIPTION:${modeLabel(i.mode)}${i.meetingLink ? ` ${i.meetingLink}` : ''}`, `LOCATION:${i.location || i.meetingLink || ''}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
}

export function ApplicationDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { data, loading, error, reload } = useApi<Detail>(`/candidate/applications/${id}`, [id]);
  useDocumentTitle(data?.job.title || 'Application');
  useLiveEvent(['notification'], () => reload());
  const [showJd, setShowJd] = useState(false);
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const reqs = useMemo(() => {
    const g: Record<string, Detail['job']['requirements']> = { mandatory: [], preferred: [], optional: [] };
    for (const r of data?.job.requirements || []) (g[r.priority] ||= []).push(r);
    return g;
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  if (!data) return null;
  const { application: a, job, recruiter: r } = data;
  const upcoming = data.interviews.find((i) => i.status === 'scheduled' || i.status === 'invited');

  const startConversation = async () => {
    if (data.conversationId) return nav(`/candidate/messages/${data.conversationId}`);
    setMsgOpen(true);
  };
  const send = async () => {
    if (!msg.trim() || !r) return;
    setSending(true);
    try {
      const res = await api.post<{ conversationId: string }>('/messages/conversations', { recruiterId: r.id, body: msg });
      toast.success('Message sent', `${r.name} has been notified.`);
      nav(`/candidate/messages/${res.conversationId}`);
    } catch (e) {
      toast.error('Message not sent', (e as ApiError).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <PageTransition>
      <Link to="/candidate/applications" className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All applications
      </Link>
      <Card className="p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-600 font-display text-[22px] font-semibold text-white">{(r?.company || r?.name || '?')[0]}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-semibold leading-tight">{job.title}</h1>
            <p className="mt-0.5 text-[14.5px] text-body">
              {r?.company || 'Company'}
              {[r?.city, r?.state].filter(Boolean).length ? ` · ${[r?.city, r?.state].filter(Boolean).join(', ')}` : ''}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {job.employmentType.map((t) => (
                <Badge key={t}>{t}</Badge>
              ))}
              <PipelineBadge status={a.status} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button icon={<MessagesSquare className="size-4" />} onClick={startConversation}>
              {data.conversationId ? 'Open conversation' : 'Message recruiter'}
            </Button>
          </div>
        </div>
        <StatusTrack status={a.status} />
        {a.status === 'selected' && (
          <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-[14px] text-brand-800">
            <Sparkles className="mr-1.5 inline size-4" /> Congratulations — you have been selected. The recruiter will contact you about next steps.
          </p>
        )}
        {a.status === 'rejected' && <p className="mt-4 rounded-xl bg-mist px-4 py-3 text-[14px] text-body">The recruiter decided not to move forward for this role. Keep your projects up to date — new shortlists happen all the time.</p>}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          {upcoming && (
            <InView>
              <Card className="border-brand-200">
                <CardHeader title="Your interview" description={upcoming.status === 'scheduled' ? 'Scheduled by the recruiter' : 'Invitation received — the recruiter will share the schedule'} />
                <div className="flex flex-wrap items-center gap-5 p-5">
                  <span className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
                    {upcoming.date ? (
                      <>
                        <span className="text-[12px]">{new Date(upcoming.date).toLocaleDateString('en-IN', { month: 'short' })}</span>
                        <span className="font-display text-[24px] font-semibold leading-none">{new Date(upcoming.date).getDate()}</span>
                      </>
                    ) : (
                      <CalendarClock className="size-6" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1 text-[14px]">
                    <p className="font-medium text-ink">
                      {upcoming.date ? new Date(`${upcoming.date}T${upcoming.time || '00:00'}`).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Date to be confirmed'}
                    </p>
                    <p className="flex items-center gap-1.5 text-body">
                      {upcoming.mode === 'video' ? <Video className="size-4" /> : upcoming.mode === 'phone' ? <Phone className="size-4" /> : <MapPin className="size-4" />}
                      {modeLabel(upcoming.mode)} · {upcoming.durationMin} minutes
                    </p>
                    {upcoming.location && <p className="text-body">{upcoming.location}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {upcoming.meetingLink && (
                      <Button size="sm" icon={<Video className="size-3.5" />} onClick={() => window.open(upcoming.meetingLink!, '_blank', 'noopener')}>
                        Join meeting
                      </Button>
                    )}
                    {icsFor(upcoming, job.title, r?.company) && (
                      <a href={icsFor(upcoming, job.title, r?.company)!} download="hiremind-interview.ics" className="inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium text-brand-700 ring-1 ring-line hover:bg-mist">
                        <CalendarPlus className="size-3.5" /> Add to calendar
                      </a>
                    )}
                  </div>
                </div>
              </Card>
            </InView>
          )}

          <InView>
            <Card>
              <CardHeader
                title="Job description"
                description={job.postedAt ? `Uploaded by the recruiter ${timeAgo(job.postedAt)}` : undefined}
                action={
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" icon={<FileText className="size-3.5" />} onClick={() => setShowJd(true)} disabled={!job.text}>
                      Full JD
                    </Button>
                    {job.fileName && (
                      <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={() => api.download(`/candidate/applications/${a.id}/jd-file`, job.fileName || 'job-description').catch((e) => toast.error('Download failed', e.message))}>
                        Original file
                      </Button>
                    )}
                  </div>
                }
              />
              <div className="space-y-5 p-5">
                {job.summary && <p className="text-[14.5px] text-body">{job.summary}</p>}
                {(['mandatory', 'preferred', 'optional'] as const).map((p) =>
                  reqs[p]?.length ? (
                    <div key={p}>
                      <p className="mb-2 flex items-center gap-2 text-[13px] font-medium text-ink">
                        <PriorityBadge p={p} /> requirements
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {reqs[p].map((q) => (
                          <span key={q.id} className={cn('rounded-lg px-2.5 py-1 text-[13px]', p === 'mandatory' ? 'bg-ink text-white' : p === 'preferred' ? 'bg-[#eef3fb] text-[#2b5aa6]' : 'bg-mist text-body')}>
                            {q.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null
                )}
                {job.responsibilities.length > 0 && (
                  <div>
                    <p className="mb-2 text-[13px] font-medium text-ink">Responsibilities</p>
                    <ul className="list-disc space-y-1 pl-5 text-[14px] text-body">
                      {job.responsibilities.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          </InView>

          {data.myMatch.length > 0 && (
            <InView>
              <Card>
                <CardHeader title="How your profile matched" description="Based on the projects, internships, certifications and skills on your profile when you were shortlisted" />
                <ul className="divide-y divide-line">
                  {data.myMatch.map((m) => (
                    <li key={m.label} className="flex flex-wrap items-start gap-2 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-medium text-ink">{m.label}</p>
                        <p className="text-[12.5px] text-muted">{m.explanation}</p>
                      </div>
                      <ReqStatusBadge status={m.status} />
                    </li>
                  ))}
                </ul>
              </Card>
            </InView>
          )}
        </div>

        <div className="space-y-5">
          {r && (
            <InView from="right">
              <Card className="overflow-hidden">
                <div className="bg-gradient-to-b from-brand-50 to-white px-5 pb-4 pt-5">
                  <p className="text-[12.5px] font-medium text-brand-700">Your recruiter</p>
                  <div className="mt-3 flex items-center gap-3">
                    <Avatar name={r.name} size={52} />
                    <div className="min-w-0">
                      <p className="truncate text-[17px] font-semibold text-ink">{r.name}</p>
                      <p className="truncate text-[13.5px] text-body">{[r.designation, r.company].filter(Boolean).join(' at ') || 'Recruiter'}</p>
                      {r.industry && <p className="text-[12.5px] text-muted">{r.industry}</p>}
                    </div>
                  </div>
                </div>
                <div className="space-y-0.5 px-3 pb-3">
                  <Contact icon={<Mail />} label="Email" href={`mailto:${r.email}`}>
                    {r.email}
                  </Contact>
                  <Contact icon={<Phone />} label="Phone" href={r.phone ? `tel:${r.phone.replace(/\s/g, '')}` : null}>
                    {r.phone}
                  </Contact>
                  <Contact icon={<Globe />} label="Company website" href={r.website}>
                    {r.website?.replace(/^https?:\/\//, '')}
                  </Contact>
                  <Contact icon={<Linkedin />} label="LinkedIn" href={r.linkedinUrl}>
                    {r.linkedinUrl?.replace(/^https?:\/\/(www\.)?/, '')}
                  </Contact>
                  <Contact icon={<MapPin />} label="Location" href={null}>
                    {[r.city, r.state].filter(Boolean).join(', ') || null}
                  </Contact>
                  <Contact icon={<Building2 />} label="Company" href={null}>
                    {r.company}
                  </Contact>
                </div>
                {r.about && (
                  <div className="border-t border-line px-5 py-4">
                    <p className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <UserRound className="size-4 text-brand-600" /> About
                    </p>
                    <p className="whitespace-pre-line text-[13.5px] text-body">{r.about}</p>
                  </div>
                )}
                <div className="border-t border-line p-4">
                  <Button className="w-full" icon={<MessagesSquare className="size-4" />} onClick={startConversation}>
                    {data.conversationId ? 'Open conversation' : 'Message recruiter'}
                  </Button>
                </div>
              </Card>
            </InView>
          )}

          <InView from="right" delay={80}>
            <Card>
              <CardHeader title="Status history" />
              <ol className="relative space-y-4 p-5 before:absolute before:bottom-6 before:left-[31px] before:top-6 before:w-px before:bg-line">
                {[...a.history].reverse().map((h, i) => (
                  <li key={i} className="relative flex gap-3">
                    <span className={cn('relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full', i === 0 ? 'bg-brand-600 text-white' : 'bg-white text-brand-700 ring-1 ring-line')}>
                      {h.to === 'rejected' ? <XCircle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                    </span>
                    <div>
                      <p className={cn('text-[14px]', i === 0 ? 'font-semibold text-ink' : 'text-body')}>{h.label}</p>
                      <p className="flex items-center gap-1 text-[12px] text-muted">
                        <Clock className="size-3" /> {new Date(h.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          </InView>
          {data.interviews.filter((i) => i !== upcoming).length > 0 && (
            <Card>
              <CardHeader title="Past interviews" />
              <ul className="divide-y divide-line">
                {data.interviews
                  .filter((i) => i !== upcoming)
                  .map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-5 py-3 text-[13.5px]">
                      <ListChecks className="size-4 text-brand-600" />
                      <span className="flex-1 text-body">
                        {i.date ? `${i.date} ${i.time || ''}` : 'Unscheduled'} · {modeLabel(i.mode)}
                      </span>
                      <Badge tone={i.status === 'completed' ? 'brand' : 'neutral'}>{i.status}</Badge>
                    </li>
                  ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <Modal open={showJd} onClose={() => setShowJd(false)} title={job.title} description={r?.company || undefined} size="lg">
        <pre className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-body">{job.text}</pre>
      </Modal>
      <Modal
        open={msgOpen}
        onClose={() => setMsgOpen(false)}
        title={`Message ${r?.name || 'recruiter'}`}
        description={`About: ${job.title}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMsgOpen(false)}>
              Cancel
            </Button>
            <Button loading={sending} disabled={!msg.trim()} onClick={send} icon={<Send className="size-4" />}>
              Send message
            </Button>
          </>
        }
      >
        <Textarea label="Message" rows={5} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Thank you for shortlisting me. Could you share more about the team I’d be joining?" />
      </Modal>
    </PageTransition>
  );
}
