import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FolderGit2, Briefcase, Award, GraduationCap, Wrench, FileText, MapPin, ExternalLink, Sparkles, CheckCircle2, AlertCircle, CircleDashed, HelpCircle, Link2Off, Activity as ActivityIcon, Bell, UserPlus, FilePlus2, ScanSearch, ListChecks, CalendarCheck, MessageSquare, ShieldCheck, Settings2, BadgeCheck, Handshake, GitBranch, TriangleAlert, XCircle, Clock } from 'lucide-react';
import { Badge, Avatar, Card } from './ui/Feedback';
import { AnimatedList } from './fx';
import { cn, STATUS_LABEL, timeAgo } from '../lib/utils';
import type { Activity, CandidateCardData, Evidence, HiddenSkill, LinkCheck, PipelineStatus, PlacementInfo, RequirementResult } from '../lib/types';

export const SOURCE_ICON: Record<string, ReactNode> = {
  project: <FolderGit2 />,
  internship: <Briefcase />,
  certification: <Award />,
  education: <GraduationCap />,
  skill: <Wrench />,
  resume: <FileText />,
  preferences: <MapPin />,
  profile: <MapPin />,
};

export function EvidenceItem({ e }: { e: Evidence }) {
  const demo = ['project', 'internship', 'certification'].includes(e.sourceType);
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-white p-3">
      <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4', demo ? 'bg-brand-50 text-brand-700' : e.sourceType === 'skill' || e.sourceType === 'resume' ? 'bg-claim-50 text-claim-600' : 'bg-mist text-muted')}>
        {SOURCE_ICON[e.sourceType] || <FileText />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13.5px] font-medium text-ink">{e.sourceTitle}</span>
          <Badge tone={demo ? 'brand' : e.sourceType === 'skill' || e.sourceType === 'resume' ? 'claim' : 'neutral'}>{e.evidenceType}</Badge>
          {e.inferred && demo && (
            <Badge tone="info" icon={<Sparkles />}>
              AI-inferred
            </Badge>
          )}
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-body">{e.excerpt}</p>
        {e.linkUrl ? (
          <a href={e.linkUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 text-[12.5px] text-brand-700 hover:underline">
            <ExternalLink className="size-3" /> {e.linkUrl.replace(/^https?:\/\//, '').slice(0, 60)}
            <span className="ml-1 text-muted">· link not verified</span>
          </a>
        ) : demo ? (
          <span className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted">
            <Link2Off className="size-3" /> No supporting link
          </span>
        ) : null}
      </div>
    </li>
  );
}

const STATUS_META: Record<string, { tone: 'brand' | 'claim' | 'miss' | 'neutral' | 'info'; label: string; icon: ReactNode }> = {
  demonstrated: { tone: 'brand', label: 'Demonstrated', icon: <CheckCircle2 /> },
  met: { tone: 'brand', label: 'Met', icon: <CheckCircle2 /> },
  claimed: { tone: 'claim', label: 'Claimed only', icon: <CircleDashed /> },
  partial: { tone: 'claim', label: 'Partially met', icon: <CircleDashed /> },
  related: { tone: 'claim', label: 'Related only', icon: <CircleDashed /> },
  unmet: { tone: 'miss', label: 'Missing', icon: <AlertCircle /> },
  review: { tone: 'neutral', label: 'Needs review', icon: <HelpCircle /> },
};

export function ReqStatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] || STATUS_META.review;
  return (
    <Badge tone={m.tone} icon={m.icon}>
      {m.label}
    </Badge>
  );
}

export function PriorityBadge({ p }: { p: string }) {
  return <Badge tone={p === 'mandatory' ? 'dark' : p === 'preferred' ? 'info' : 'neutral'}>{p[0].toUpperCase() + p.slice(1)}</Badge>;
}

export function RequirementResultRow({ r, defaultOpen = false }: { r: RequirementResult; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-line bg-white">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left">
        <span className="min-w-0 flex-1 text-[14px] font-medium text-ink">{r.label}</span>
        <PriorityBadge p={r.priority} />
        <ReqStatusBadge status={r.status} />
        <span className="w-14 text-right text-[12px] tabular-nums text-muted">{Math.round(r.strength * 100)}%</span>
      </button>
      {open && (
        <div className="border-t border-line px-4 py-3">
          <p className="text-[13.5px] text-body">{r.explanation}</p>
          {r.evidence.length > 0 && (
            <ul className="mt-3 space-y-2">
              {r.evidence.map((e, i) => (
                <EvidenceItem key={i} e={e} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function HiddenSkillsList({ items, compact }: { items: HiddenSkill[]; compact?: boolean }) {
  if (!items.length) return <p className="text-[14px] text-muted">No additional skills were inferred from projects or internships.</p>;
  return (
    <ul className="space-y-2">
      {items.slice(0, compact ? 4 : undefined).map((h) => (
        <li key={h.skill + h.sourceId} className="rounded-xl border border-line bg-white p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Sparkles className="size-4 text-brand-600" />
            <span className="font-medium text-ink">{h.skill}</span>
            <Badge tone={h.confidence === 'high' ? 'brand' : h.confidence === 'medium' ? 'info' : 'neutral'}>{h.confidence} confidence</Badge>
            <Badge tone="claim">{h.verificationStatus}</Badge>
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted">
            {h.sourceType === 'project' ? 'Project' : 'Internship'}: <span className="text-ink">{h.sourceTitle}</span>
          </p>
          <p className="mt-0.5 text-[13px] text-body">“{h.excerpt}”</p>
        </li>
      ))}
    </ul>
  );
}

/** Result of the GitHub evidence check for one link. */
export function LinkCheckBadge({ check, detail = false }: { check?: LinkCheck | null; detail?: boolean }) {
  if (!check) return <Badge tone="neutral" icon={<Clock />}>Not checked yet</Badge>;
  const map: Record<LinkCheck['status'], { tone: 'brand' | 'claim' | 'miss' | 'neutral' | 'info'; label: string; icon: ReactNode }> = {
    verified: { tone: 'brand', label: check.repo || check.profile ? 'GitHub verified' : 'Link verified', icon: <BadgeCheck /> },
    reachable: { tone: 'info', label: 'Link works', icon: <CheckCircle2 /> },
    mismatch: { tone: 'claim', label: 'Language mismatch', icon: <TriangleAlert /> },
    not_found: { tone: 'miss', label: 'Not found', icon: <XCircle /> },
    unreachable: { tone: 'neutral', label: 'Could not reach', icon: <Link2Off /> },
    not_github: { tone: 'neutral', label: 'Not a GitHub link', icon: <Link2Off /> },
    error: { tone: 'neutral', label: 'Check failed', icon: <AlertCircle /> },
  };
  const m = map[check.status] || map.error;
  const langs = check.repo?.languages || check.profile?.languages || [];
  return (
    <span className="inline-flex flex-col gap-1">
      <span title={check.message}>
        <Badge tone={m.tone} icon={m.icon}>
          {m.label}
        </Badge>
      </span>
      {detail && (
        <span className="text-[12px] text-muted">
          {check.message}
          {langs.length > 0 && (
            <span className="ml-1 inline-flex items-center gap-1">
              <GitBranch className="size-3" /> {langs.slice(0, 6).join(', ')}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/** "Placed at <company>" badge shown to recruiters, plus whether the candidate is still open to offers. */
export function PlacementBadge({ p, showOpen = true }: { p?: PlacementInfo | null; showOpen?: boolean }) {
  if (!p?.placed) return null;
  const first = p.placements[0];
  const more = p.placements.length - 1;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone="brand" icon={<BadgeCheck />}>
        {first.byYou ? 'Hired by you' : `Placed at ${first.company}`}
        {more > 0 ? ` +${more}` : ''}
      </Badge>
      {showOpen &&
        (p.openToOffers ? (
          <Badge tone="info" icon={<Handshake />}>
            Open to more offers
          </Badge>
        ) : (
          <Badge tone="claim">Not looking</Badge>
        ))}
    </span>
  );
}

export function PipelineBadge({ status }: { status: PipelineStatus }) {
  const tone = status === 'selected' ? 'brand' : status === 'rejected' ? 'miss' : status === 'matched' ? 'neutral' : 'info';
  return <Badge tone={tone}>{STATUS_LABEL[status]}</Badge>;
}

const ACT_ICON: Record<string, ReactNode> = {
  account: <UserPlus />,
  profile_created: <UserPlus />,
  profile_updated: <Settings2 />,
  project_added: <FolderGit2 />,
  certification_added: <Award />,
  internship_added: <Briefcase />,
  education_added: <GraduationCap />,
  skill_added: <Wrench />,
  discovered: <ScanSearch />,
  status_update: <CalendarCheck />,
  status_change: <CalendarCheck />,
  jd_uploaded: <FilePlus2 />,
  jd_analyzed: <ScanSearch />,
  jd_edited: <ScanSearch />,
  shortlist_generated: <ListChecks />,
  interview: <CalendarCheck />,
  message: <MessageSquare />,
  recruiter_message: <MessageSquare />,
  info_request: <MessageSquare />,
  privacy: <ShieldCheck />,
  assistant: <Sparkles />,
  compare: <ListChecks />,
};

export function ActivityTimeline({ items, empty = 'No activity yet.' }: { items: Activity[]; empty?: string }) {
  if (!items.length) return <p className="py-6 text-center text-[14px] text-muted">{empty}</p>;
  return (
    <AnimatedList className="relative space-y-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line">
      {items.map((a) => (
        <div key={a.id} className="relative flex gap-3">
          <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-white text-brand-700 [&_svg]:size-3.5">{ACT_ICON[a.type] || <ActivityIcon />}</span>
          <div className="pt-1">
            <p className="text-[13.5px] text-ink">{a.message}</p>
            <p className="text-[12px] text-muted">{timeAgo(a.createdAt)}</p>
          </div>
        </div>
      ))}
    </AnimatedList>
  );
}

export function StatCard({ icon, label, value, hint, to }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode; to?: string }) {
  const body = (
    <Card className={cn('h-full p-5', to && 'tl-lift hover:border-brand-200')}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted">{label}</p>
        <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700 [&_svg]:size-4">{icon}</span>
      </div>
      <p className="mt-3 font-display text-[30px] font-semibold leading-none text-ink">{value}</p>
      {hint && <p className="mt-2 text-[12.5px] text-muted">{hint}</p>}
    </Card>
  );
  return to ? (
    <Link to={to} className="block h-full rounded-[var(--radius-card)]">
      {body}
    </Link>
  ) : (
    body
  );
}

export function CandidateMini({ c, right, to }: { c: CandidateCardData; right?: ReactNode; to?: string }) {
  const inner = (
    <div className="flex items-start gap-3">
      <Avatar name={c.fullName} path={c.avatarPath} size={44} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate font-semibold text-ink">{c.fullName}</span>
          <PlacementBadge p={c.placement} />
        </div>
        <p className="truncate text-[13px] text-muted">{c.headline || c.education || 'Candidate'}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted">
          <MapPin className="size-3" /> {[c.city, c.state].filter(Boolean).join(', ') || 'Location not set'}
        </p>
      </div>
      {right}
    </div>
  );
  return to ? (
    <Link to={to} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function SkillChips({ skills, highlight = [], max = 8 }: { skills: string[]; highlight?: string[]; max?: number }) {
  const hl = new Set(highlight.map((h) => h.toLowerCase()));
  const shown = skills.slice(0, max);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((s) => (
        <span key={s} className={cn('rounded-md px-2 py-0.5 text-[12px]', hl.has(s.toLowerCase()) ? 'bg-brand-50 font-medium text-brand-800 ring-1 ring-brand-100' : 'bg-mist text-body')}>
          {s}
        </span>
      ))}
      {skills.length > max && <span className="rounded-md px-1.5 py-0.5 text-[12px] text-muted">+{skills.length - max}</span>}
    </div>
  );
}

export const EngineBadge = ({ engine, model }: { engine: 'llm' | 'rules'; model?: string | null }) =>
  engine === 'llm' ? (
    <Badge tone="brand" icon={<Sparkles />}>
      LLM · {model}
    </Badge>
  ) : null;
