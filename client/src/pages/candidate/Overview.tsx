import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { celebrate } from '../../components/fx/interactive';
import { Wrench, FolderGit2, Briefcase, Award, Eye, EyeOff, Check, Circle, CalendarClock, ArrowRight, Bell, Video, MapPin, Phone, PartyPopper } from 'lucide-react';
import { Card, CardHeader, ErrorState, PageHeader, ProgressBar, Badge, Skeleton, ScoreRing } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
import { ActivityTimeline, HiddenSkillsList, StatCard, PipelineBadge } from '../../components/shared';
import { CountUp, PageTransition } from '../../components/fx';
import { ColumnChart, DonutChart } from '../../components/charts';
import { useToast } from '../../components/ui/Overlay';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ProfileSetupPrompt } from './ProfileSetupPrompt';
import { useApi, useDocumentTitle } from '../../lib/hooks';
import { useLiveEvent } from '../../lib/realtime';
import { cn, modeLabel, timeAgo } from '../../lib/utils';
import type { Activity, HiddenSkill, Interview, Notification, PipelineStatus, PlacementInfo } from '../../lib/types';

interface OverviewData {
  name: string;
  completion: { percent: number; checks: { label: string; ok: boolean }[] };
  counts: { skills: number; projects: number; internships: number; certifications: number; education: number };
  visibility: 'visible' | 'hidden';
  activities: Activity[];
  notifications: Notification[];
  unread: number;
  applications: { id: string; jobTitle: string; company: string | null; status: PipelineStatus; statusLabel: string; updatedAt: string; history: { status: string; label: string; at: string }[] }[];
  interviews: (Interview & { jobTitle: string; company: string })[];
  hiddenSkills: HiddenSkill[];
  placement?: PlacementInfo;
  resume?: { uploaded: boolean; readable: boolean };
  charts?: { profileMix: { name: string; value: number }[]; skillsByCategory: { name: string; value: number }[]; applicationsByStatus: { name: string; value: number }[] };
}

/** Shown once a company has selected the candidate. They choose whether other companies may still make offers. */
function PlacedBanner({ placement, onChange }: { placement: PlacementInfo; onChange: (p: PlacementInfo) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = async (v: boolean) => {
    setBusy(true);
    try {
      const r = await api.put<{ placement: PlacementInfo }>('/candidate/offers', { openToOffers: v });
      onChange(r.placement);
      toast.success(v ? 'Open to more offers' : 'Marked as not looking', v ? 'Other companies can still shortlist you and make offers.' : 'Recruiters will see that you are not looking for more offers.');
    } catch (e) {
      toast.error('Could not update', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="mb-4 flex flex-col gap-4 border-brand-200 bg-brand-50/60 p-5 sm:flex-row sm:items-center">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
        <PartyPopper className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[17px] font-semibold text-ink">You're placed at {placement.placements.map((p) => p.company).join(', ')} 🎉</h2>
        <p className="text-[13.5px] text-body">Other recruiters now see a “Placed” badge on your profile. Choose whether you still want offers from other companies.</p>
      </div>
      <div className={cn('shrink-0 sm:w-80', busy && 'pointer-events-none opacity-60')}>
        <p className="mb-1.5 text-[13px] font-medium text-ink">
          Open to more offers?{' '}
          <span className={cn('ml-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold', placement.openToOffers ? 'bg-brand-600 text-white' : 'bg-[#9aa5ae] text-white')}>{placement.openToOffers ? 'ON' : 'OFF'}</span>
        </p>
        {/* Two clear choices instead of a small switch, so the current state is obvious. */}
        <div role="radiogroup" aria-label="Open to more offers" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-white p-1">
          {[
            { v: true, label: 'Yes, open' },
            { v: false, label: 'No, not looking' },
          ].map((o) => {
            const active = placement.openToOffers === o.v;
            return (
              <button
                key={String(o.v)}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => !active && toggle(o.v)}
                className={cn('rounded-lg px-3 py-2 text-[13px] font-medium transition-colors', active ? (o.v ? 'bg-brand-600 text-white shadow-sm' : 'bg-ink text-white shadow-sm') : 'text-body hover:bg-mist')}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[12px] text-muted">{placement.openToOffers ? 'Other companies can still shortlist and select you.' : 'Recruiters see “Not looking” on your profile.'}</p>
      </div>
    </Card>
  );
}

const CHECK_LINKS: Record<string, string> = {
  'Basic details': '/candidate/profile',
  'Professional summary': '/candidate/profile',
  Education: '/candidate/education',
  'At least 3 skills': '/candidate/skills',
  'At least one project': '/candidate/projects',
  'Internship / experience': '/candidate/experience',
  Certification: '/candidate/certifications',
  'GitHub or portfolio link': '/candidate/links',
  'Work preferences': '/candidate/preferences',
  'Resume uploaded': '/candidate/links',
};

export default function CandidateOverview() {
  useDocumentTitle('Overview');
  const { data, loading, error, reload, setData } = useApi<OverviewData>('/candidate/overview');
  const { user } = useAuth();
  useLiveEvent(['notification'], () => reload());

  // Celebrate real milestones once: a "selected" decision, or reaching a 100% complete profile.
  useEffect(() => {
    if (!data) return;
    const once = (key: string) => {
      try {
        if (sessionStorage.getItem(key)) return false;
        sessionStorage.setItem(key, '1');
      } catch {
        /* ignore */
      }
      return true;
    };
    // A "selected" decision has its own full celebration (SelectionCelebration in the dashboard layout).
    if (data.completion.percent === 100 && !data.applications.some((a) => a.status === 'selected') && once('tl-cel-profile-100')) celebrate();
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  if (!data) return null;
  const first = data.name.split(' ')[0];
  const missing = data.completion.checks.filter((c) => !c.ok);

  return (
    <PageTransition>
      <PageHeader
        title={`Welcome back, ${first}`}
        description={data.completion.percent < 100 ? 'Profiles with projects and internships appear in far more shortlists. Finish the steps below.' : 'Your profile is complete. Keep projects up to date as you build new things.'}
        actions={
          <Badge tone={data.visibility === 'visible' ? 'brand' : 'miss'} icon={data.visibility === 'visible' ? <Eye /> : <EyeOff />} className="py-1 text-[13px]">
            {data.visibility === 'visible' ? 'Visible to recruiters' : 'Hidden from recruiters'}
          </Badge>
        }
      />

      {data.placement?.placed && (
        <PlacedBanner
          placement={data.placement}
          onChange={(p) => {
            setData((d) => (d ? { ...d, placement: p } : d));
            // Fetch again so any older background refresh cannot bring back the previous value.
            reload();
          }}
        />
      )}
      {user && <ProfileSetupPrompt userId={user.id} completion={data.completion.percent} counts={data.counts} resume={data.resume} onSaved={reload} />}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
          <ScoreRing value={data.completion.percent} size={112} stroke={9} label="Profile completion" />
          <div className="flex-1">
            <h2 className="text-[18px] font-semibold">Profile {data.completion.percent}% complete</h2>
            <ProgressBar value={data.completion.percent} className="mt-2" />
            <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
              {data.completion.checks.map((c) => (
                <li key={c.label}>
                  <Link to={CHECK_LINKS[c.label] || '/candidate/profile'} className={cn('flex items-center gap-2 text-[13.5px]', c.ok ? 'text-muted' : 'text-ink hover:text-brand-700')}>
                    {c.ok ? <Check className="size-3.5 text-brand-600" /> : <Circle className="size-3.5 text-muted" />}
                    <span className={c.ok ? 'line-through decoration-line' : ''}>{c.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {missing.length > 0 && (
              <Button size="sm" className="mt-4" to={CHECK_LINKS[missing[0].label]}>
                Next: {missing[0].label.toLowerCase()}
              </Button>
            )}
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-4">
          <StatCard icon={<Wrench />} label="Skills added" value={<CountUp to={data.counts.skills} />} to="/candidate/skills" />
          <StatCard icon={<FolderGit2 />} label="Projects" value={<CountUp to={data.counts.projects} />} to="/candidate/projects" />
          <StatCard icon={<Briefcase />} label="Internships & jobs" value={<CountUp to={data.counts.internships} />} to="/candidate/experience" />
          <StatCard icon={<Award />} label="Certifications" value={<CountUp to={data.counts.certifications} />} to="/candidate/certifications" />
        </div>
      </div>

      {data.charts && (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Your profile at a glance" description="What recruiters can see as evidence" />
            <div className="px-5 py-4">
              <DonutChart data={data.charts.profileMix} centerLabel="items" />
            </div>
          </Card>
          <Card>
            <CardHeader title="Skills by category" description="Spread of the skills you listed" />
            <div className="px-5 py-4">
              <ColumnChart data={data.charts.skillsByCategory} unit="skills" />
            </div>
          </Card>
          <Card>
            <CardHeader title="Recruitment progress" description="Where you stand with each company" />
            <div className="px-5 py-4">
              {data.charts.applicationsByStatus.length ? (
                <DonutChart data={data.charts.applicationsByStatus} centerLabel="companies" unit="companies" />
              ) : (
                <p className="py-10 text-center text-[13.5px] text-muted">No recruiter has shortlisted you yet. Complete your profile to appear in more searches.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {(data.applications.length > 0 || data.interviews.length > 0) && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Recruitment status" description="Updates from recruiters who shortlisted you" />
            <ul className="divide-y divide-line">
              {data.applications.map((a) => (
                <li key={a.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link to={`/candidate/applications/${a.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">
                        {a.jobTitle}
                      </Link>
                      <p className="text-[13px] text-muted">{a.company || 'Recruiter'} · updated {timeAgo(a.updatedAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <PipelineBadge status={a.status} />
                      <Button size="sm" variant="secondary" to={`/candidate/applications/${a.id}`}>
                        View details
                      </Button>
                    </div>
                  </div>
                  <ol className="mt-3 flex flex-wrap gap-1.5">
                    {a.history.map((h, i) => (
                      <li key={i} className="flex items-center gap-1.5 text-[12px] text-muted">
                        {i > 0 && <ArrowRight className="size-3" />}
                        {h.label}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
              {!data.applications.length && <li className="px-5 py-6 text-[14px] text-muted">No recruiter has shortlisted you yet.</li>}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Upcoming interviews" />
            <ul className="divide-y divide-line">
              {data.interviews.map((i) => (
                <li key={i.id} className="flex gap-4 px-5 py-4">
                  <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-800">
                    {i.date ? (
                      <>
                        <span className="text-[11px] leading-none">{new Date(i.date).toLocaleDateString('en-IN', { month: 'short' })}</span>
                        <span className="font-display text-[18px] font-semibold leading-tight">{new Date(i.date).getDate()}</span>
                      </>
                    ) : (
                      <CalendarClock className="size-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{i.jobTitle}</p>
                    <p className="text-[13px] text-muted">{i.company}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-body">
                      <span className="inline-flex items-center gap-1">
                        {i.mode === 'video' ? <Video className="size-3.5" /> : i.mode === 'phone' ? <Phone className="size-3.5" /> : <MapPin className="size-3.5" />}
                        {modeLabel(i.mode)}
                      </span>
                      {i.date ? `${i.time || ''} · ${i.durationMin} min` : 'Awaiting schedule'}
                    </p>
                    {i.meetingLink && (
                      <a href={i.meetingLink} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13px] font-medium text-brand-700 underline">
                        Join meeting
                      </a>
                    )}
                    {i.location && <p className="text-[13px] text-muted">{i.location}</p>}
                  </div>
                </li>
              ))}
              {!data.interviews.length && <li className="px-5 py-6 text-[14px] text-muted">No interviews scheduled.</li>}
            </ul>
          </Card>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader
            title="Latest notifications"
            action={
              <Link to="/candidate/notifications" className="text-[13px] font-medium text-brand-700 hover:underline">
                View all{data.unread ? ` (${data.unread} new)` : ''}
              </Link>
            }
          />
          <ul className="divide-y divide-line">
            {data.notifications.map((n) => (
              <li key={n.id} className="flex gap-3 px-5 py-3">
                <Bell className={cn('mt-0.5 size-4 shrink-0', n.read ? 'text-muted' : 'text-brand-600')} />
                <div className="min-w-0">
                  <p className={cn('truncate text-[13.5px]', n.read ? 'text-body' : 'font-semibold text-ink')}>{n.title}</p>
                  <p className="text-[12px] text-muted">{timeAgo(n.createdAt)}</p>
                </div>
              </li>
            ))}
            {!data.notifications.length && <li className="px-5 py-6 text-[14px] text-muted">Nothing yet.</li>}
          </ul>
        </Card>
        <Card className="lg:col-span-1">
          <CardHeader title="Recent activity" />
          <div className="max-h-[360px] overflow-y-auto px-5 py-4 scrollbar-thin">
            <ActivityTimeline items={data.activities} />
          </div>
        </Card>
        <Card className="lg:col-span-1">
          <CardHeader title="Skills found in your work" description="Detected in your project and internship descriptions but not in your skills list" />
          <div className="px-5 py-4">
            <HiddenSkillsList items={data.hiddenSkills} compact />
            {data.hiddenSkills.length > 0 && (
              <Button size="sm" variant="subtle" className="mt-3" to="/candidate/skills">
                Review and add to skills
              </Button>
            )}
          </div>
        </Card>
      </div>
    </PageTransition>
  );
}
