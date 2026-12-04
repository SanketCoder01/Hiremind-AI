import { motion } from 'framer-motion';
import { Bell, Users, FileText, ListChecks, UserCheck, CalendarClock, Plus, Search, Bot, GitCompare, ChevronRight, Building2 } from 'lucide-react';
import { useApi, useBadges } from '../../lib/hooks';
import { useLive } from '../../lib/realtime';
import { useAuth } from '../../lib/auth';
import { useNav, useRefreshOn } from '../../lib/nav';
import { cn, firstName, greeting, timeAgo } from '../../lib/utils';
import { haptic } from '../../lib/env';
import type { Activity, Interview } from '../../lib/types';
import { Avatar, Badge, Card, ErrorBox, IconButton, Reveal, Section, SeeAll, Skeleton, Stat } from '../../ui/core';
import { Donut, HBars } from '../../ui/Charts';
import { Screen } from '../../ui/Screen';
import { InterviewCard } from '../candidate/Home';

interface Overview {
  totals: { candidates: number; jdAnalyses: number; jds: number; shortlists: number; shortlisted: number; pendingInterviews: number };
  byState: { name: string; value: number }[];
  byRegion: { name: string; value: number }[];
  placementSummary?: { name: string; value: number }[];
  topSkills: { name: string; value: number }[];
  pipeline: { status: string; label: string; value: number }[];
  recentJds: { id: string; title: string; status: string; createdAt: string; shortlists: number }[];
  activities: Activity[];
  upcomingInterviews: (Interview & { candidateName: string; jobTitle: string })[];
}

export function RecruiterHome() {
  const nav = useNav();
  const { user } = useAuth();
  const badges = useBadges(true);
  const { data: d, loading, error, reload } = useApi<Overview>('/recruiter/overview');
  useLive(['candidates_changed', 'notification'], () => reload(), 30000);
  useRefreshOn(['jds', 'shortlists', 'pipeline'], reload);

  const actions = [
    { icon: <Plus />, label: 'New job', onClick: () => nav.push('jdNew'), grad: true },
    { icon: <Search />, label: 'Search', onClick: () => nav.setTab('candidates') },
    { icon: <Bot />, label: 'Assistant', onClick: () => nav.push('assistant') },
    { icon: <GitCompare />, label: 'Compare', onClick: () => nav.push('compare', {}) },
  ];

  return (
    <Screen
      title="Home"
      tabbar
      back={false}
      onRefresh={reload}
      left={
        <button onClick={() => nav.push('recruiterProfile')} className="tap ml-2">
          <Avatar name={user?.fullName} path={user?.avatarPath} size={36} />
        </button>
      }
      right={
        <IconButton label="Notifications" badge={badges.notifications} onClick={() => nav.push('notifications')}>
          <Bell />
        </IconButton>
      }
    >
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-1">
        <p className="text-[14.5px] font-medium text-muted">{greeting()},</p>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{firstName(user?.fullName)} 👋</h1>
        {user?.company && (
          <p className="mt-1 flex items-center gap-1.5 text-[13.5px] text-body">
            <Building2 className="size-4 text-muted" /> {user.company}
          </p>
        )}
      </motion.div>

      <div className="mt-5 grid grid-cols-4 gap-2.5">
        {actions.map((a, i) => (
          <motion.button
            key={a.label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i }}
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              haptic('light');
              a.onClick();
            }}
            className="flex flex-col items-center gap-1.5"
          >
            <span className={cn('flex size-[58px] items-center justify-center rounded-[20px] [&_svg]:size-6', a.grad ? 'grad-brand text-white shadow-[var(--shadow-float)]' : 'bg-soft text-ink')}>{a.icon}</span>
            <span className="text-[12px] font-semibold text-body">{a.label}</span>
          </motion.button>
        ))}
      </div>

      {error && <div className="mt-4"><ErrorBox message={error} onRetry={reload} /></div>}

      {loading && !d ? (
        <div className="mt-5 grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[112px]" />
          ))}
        </div>
      ) : d ? (
        <>
          <Reveal className="mt-5">
            <div className="relative overflow-hidden rounded-[26px] bg-navy p-5 text-white">
              <div className="absolute -right-10 -top-10 size-44 rounded-full bg-gradient-to-br from-blue to-violet opacity-60 blur-2xl" />
              <p className="relative text-[13px] font-medium text-white/70">Talent pool</p>
              <p className="relative mt-1 text-[38px] font-bold leading-none tracking-tight">{d.totals.candidates.toLocaleString('en-IN')}</p>
              <p className="relative mt-1 text-[13px] text-white/70">visible candidates ready to match</p>
              <button onClick={() => nav.setTab('candidates')} className="tap relative mt-4 inline-flex items-center gap-1 rounded-full bg-white/15 px-4 py-2 text-[13.5px] font-semibold">
                Browse candidates <ChevronRight className="size-4" />
              </button>
            </div>
          </Reveal>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Reveal i={0}><Stat label="Job descriptions" value={d.totals.jds} icon={<FileText />} onClick={() => nav.setTab('jobs')} /></Reveal>
            <Reveal i={1}><Stat label="Shortlists" value={d.totals.shortlists} icon={<ListChecks />} tone="violet" onClick={() => nav.setTab('jobs')} /></Reveal>
            <Reveal i={2}><Stat label="Shortlisted" value={d.totals.shortlisted} icon={<UserCheck />} tone="good" /></Reveal>
            <Reveal i={3}><Stat label="Pending interviews" value={d.totals.pendingInterviews} icon={<CalendarClock />} tone="warn" onClick={() => nav.push('interviews')} /></Reveal>
          </div>

          {d.upcomingInterviews.length > 0 && (
            <Section title="Upcoming interviews" action={<SeeAll onClick={() => nav.push('interviews')} />}>
              <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
                {d.upcomingInterviews.map((i, n) => (
                  <motion.div key={i.id} initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: n * 0.06 }} className="w-[82%] shrink-0 snap-start">
                    <InterviewCard i={{ ...i, company: i.candidateName }} onClick={() => nav.push('match', { id: i.matchId })} />
                  </motion.div>
                ))}
              </div>
            </Section>
          )}

          {d.pipeline.some((p) => p.value > 0) && (
            <Section title="Hiring pipeline">
              <Reveal>
                <Card>
                  <HBars data={d.pipeline.map((p) => ({ name: p.label, value: p.value }))} />
                </Card>
              </Reveal>
            </Section>
          )}

          {d.recentJds.length > 0 && (
            <Section title="Recent jobs" action={<SeeAll onClick={() => nav.setTab('jobs')} />}>
              <div className="space-y-2.5">
                {d.recentJds.slice(0, 4).map((j, i) => (
                  <Reveal key={j.id} i={i}>
                    <Card onClick={() => nav.push('jdDetail', { id: j.id })} className="flex items-center gap-3">
                      <span className="flex size-11 items-center justify-center rounded-2xl bg-blue-50 text-blue">
                        <FileText className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-ink">{j.title}</p>
                        <p className="text-[12.5px] text-muted">
                          {timeAgo(j.createdAt)} · {j.shortlists} shortlist{j.shortlists === 1 ? '' : 's'}
                        </p>
                      </div>
                      <Badge tone={j.status === 'analyzed' ? 'good' : 'gray'} className="capitalize">{j.status}</Badge>
                    </Card>
                  </Reveal>
                ))}
              </div>
            </Section>
          )}

          {d.topSkills.length > 0 && (
            <Section title="Top skills in the pool">
              <Reveal>
                <Card>
                  <HBars data={d.topSkills.slice(0, 7)} />
                </Card>
              </Reveal>
            </Section>
          )}

          {d.byRegion.some((r) => r.value > 0) && (
            <Section title="Candidates by region">
              <Reveal>
                <Card>
                  <Donut data={d.byRegion} center={{ value: d.totals.candidates, label: 'Candidates' }} />
                </Card>
              </Reveal>
            </Section>
          )}

          {d.placementSummary && d.placementSummary.some((r) => r.value > 0) && (
            <Section title="Placement status">
              <Reveal>
                <Card>
                  <Donut data={d.placementSummary} />
                </Card>
              </Reveal>
            </Section>
          )}

          {d.activities.length > 0 && (
            <Section title="Recent activity" action={<SeeAll onClick={() => nav.push('activity')} />}>
              <Card>
                <ol className="relative ml-2 border-l-2 border-line">
                  {d.activities.slice(0, 5).map((a, i) => (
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
            </Section>
          )}
          <div className="mt-6 flex items-center justify-center gap-2 text-[12px] text-faint">
            <Users className="size-3.5" /> Matching uses evidence only — never gender, age or contact details.
          </div>
        </>
      ) : null}
    </Screen>
  );
}
