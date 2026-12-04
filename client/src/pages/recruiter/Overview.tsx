import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, FileText, ScanSearch, ListChecks, UserCheck, CalendarClock, FileUp, ArrowRight, Bot } from 'lucide-react';
import { Card, CardHeader, ErrorState, PageHeader, Skeleton, Badge, EmptyState } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
import { ActivityTimeline, StatCard } from '../../components/shared';
import { CountUp, PageTransition } from '../../components/fx';
import { DonutChart } from '../../components/charts';
import { useApi, useDocumentTitle } from '../../lib/hooks';
import { useLiveEvent } from '../../lib/realtime';
import { useAuth } from '../../lib/auth';
import { modeLabel, timeAgo } from '../../lib/utils';
import type { Activity, Interview } from '../../lib/types';

interface OverviewData {
  totals: { candidates: number; jdAnalyses: number; jds: number; shortlists: number; shortlisted: number; pendingInterviews: number };
  byState: { name: string; value: number }[];
  byRegion: { name: string; value: number }[];
  placementSummary?: { name: string; value: number }[];
  topSkills: { name: string; value: number }[];
  pipeline: { status: string; label: string; value: number }[];
  recentJds: { id: string; title: string; status: string; createdAt: string; engine?: string; shortlists: number }[];
  activities: Activity[];
  upcomingInterviews: (Interview & { candidateName: string; jobTitle: string })[];
}

const axis = { fontSize: 12, fill: 'var(--color-muted)' };

function ChartTip({ active, payload, label, unit = 'candidates' }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-[12.5px] shadow-[var(--shadow-lift)]">
      <p className="font-medium text-ink">{label}</p>
      <p className="text-muted">
        {payload[0].value} {unit}
      </p>
    </div>
  );
}

function HBar({ data, height, unit }: { data: { name: string; value: number }[]; height: number; unit?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke="var(--color-line)" />
        <XAxis type="number" allowDecimals={false} tick={axis} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" width={118} tick={axis} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: 'var(--color-mist)' }} content={<ChartTip unit={unit} />} />
        <Bar dataKey="value" fill="var(--color-brand-500)" radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function RecruiterOverview() {
  useDocumentTitle('Recruiter overview');
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<OverviewData>('/recruiter/overview');
  useLiveEvent(['candidates_changed', 'notification'], () => reload());

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  if (!data) return null;
  const t = data.totals;
  const pipeline = data.pipeline.filter((p) => p.status !== 'matched');

  return (
    <PageTransition>
      <PageHeader
        title={`Hello, ${user?.fullName.split(' ')[0]}`}
        description="Upload a JD to generate an evidence-based shortlist. Candidate data on this page updates live."
        actions={
          <>
            <Button variant="secondary" to="/recruiter/assistant" icon={<Bot className="size-4" />}>
              Ask the assistant
            </Button>
            <Button to="/recruiter/upload" icon={<FileUp className="size-4" />}>
              Upload JD
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={<Users />} label="Registered candidates" value={<CountUp to={t.candidates} />} to="/recruiter/candidates" hint="Visible profiles" />
        <StatCard icon={<FileText />} label="JDs uploaded" value={<CountUp to={t.jds} />} to="/recruiter/jds" />
        <StatCard icon={<ScanSearch />} label="JD analyses" value={<CountUp to={t.jdAnalyses} />} to="/recruiter/jds" />
        <StatCard icon={<ListChecks />} label="Shortlists generated" value={<CountUp to={t.shortlists} />} to="/recruiter/shortlists" />
        <StatCard icon={<UserCheck />} label="Shortlisted candidates" value={<CountUp to={t.shortlisted} />} to="/recruiter/shortlists" hint="In progress" />
        <StatCard icon={<CalendarClock />} label="Pending interviews" value={<CountUp to={t.pendingInterviews} />} to="/recruiter/interviews" />
      </div>

      {t.candidates === 0 ? (
        <EmptyState className="mt-6" icon={<Users />} title="No candidates have registered yet" description="As candidates sign up and complete their profiles, regional and skill charts appear here automatically." />
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
          <Card>
            <CardHeader title="Candidates by state" description="Visible profiles, all of India" action={<Link className="text-[13px] font-medium text-brand-700 hover:underline" to="/recruiter/candidates">Explore regions</Link>} />
            <div className="px-3 py-4">
              <HBar data={data.byState.slice(0, 12)} height={Math.max(220, Math.min(12, data.byState.length) * 30)} />
            </div>
          </Card>
          <div className="grid gap-4">
            <Card>
              <CardHeader title="Candidates by region" description="Share of visible profiles" />
              <div className="px-5 py-4">
                <DonutChart data={data.byRegion} unit="candidates" centerLabel="candidates" height={170} />
              </div>
            </Card>
            {data.placementSummary && (
              <Card>
                <CardHeader title="Placement status" description="Across all registered candidates" />
                <div className="px-5 py-4">
                  <DonutChart data={data.placementSummary} unit="candidates" centerLabel="candidates" height={170} colors={{ 'Not placed yet': '#2b6cc4', 'Placed · open to offers': '#12866f', 'Placed · not looking': '#c98a12' }} />
                </div>
              </Card>
            )}
            <Card>
              <CardHeader title="Most common skills" />
              <div className="px-3 py-4">
                <HBar data={data.topSkills.slice(0, 6)} height={200} />
              </div>
            </Card>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Hiring pipeline" description="Eligible candidates across your shortlists by status" />
          <div className="px-3 py-4">
            {pipeline.some((p) => p.value) ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={pipeline} margin={{ left: 0, right: 12, top: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="label" tick={{ ...axis, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                  <YAxis allowDecimals={false} tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip cursor={{ fill: 'var(--color-mist)' }} content={<ChartTip />} />
                  <Bar dataKey="value" fill="var(--color-brand-500)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="px-3 py-10 text-center text-[14px] text-muted">Shortlist candidates to see your pipeline here.</p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Upcoming interviews" action={<Link className="text-[13px] font-medium text-brand-700 hover:underline" to="/recruiter/interviews">Manage</Link>} />
          <ul className="divide-y divide-line">
            {data.upcomingInterviews.map((i) => (
              <li key={i.id} className="px-5 py-3">
                <p className="text-[14px] font-medium text-ink">{i.candidateName}</p>
                <p className="text-[12.5px] text-muted">
                  {i.jobTitle} · {i.date ? `${i.date} ${i.time || ''}` : 'Not scheduled'} · {modeLabel(i.mode)}
                </p>
              </li>
            ))}
            {!data.upcomingInterviews.length && <li className="px-5 py-8 text-center text-[14px] text-muted">No interviews pending.</li>}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent JD uploads" action={<Link className="text-[13px] font-medium text-brand-700 hover:underline" to="/recruiter/jds">All JDs</Link>} />
          <ul className="divide-y divide-line">
            {data.recentJds.map((j) => (
              <li key={j.id}>
                <Link to={`/recruiter/jds/${j.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-mist/60">
                  <FileText className="size-4 text-brand-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{j.title}</p>
                    <p className="text-[12.5px] text-muted">
                      {timeAgo(j.createdAt)} · {j.shortlists} shortlist{j.shortlists === 1 ? '' : 's'}
                    </p>
                  </div>
                  <Badge tone={j.status === 'matched' ? 'brand' : j.status === 'analyzed' ? 'info' : 'neutral'}>{j.status}</Badge>
                  <ArrowRight className="size-4 text-muted" />
                </Link>
              </li>
            ))}
            {!data.recentJds.length && (
              <li className="px-5 py-8 text-center">
                <p className="text-[14px] text-muted">No JDs yet.</p>
                <Button size="sm" className="mt-3" to="/recruiter/upload">
                  Upload your first JD
                </Button>
              </li>
            )}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Recent activity" action={<Link className="text-[13px] font-medium text-brand-700 hover:underline" to="/recruiter/activity">History</Link>} />
          <div className="max-h-[340px] overflow-y-auto px-5 py-4 scrollbar-thin">
            <ActivityTimeline items={data.activities} />
          </div>
        </Card>
      </div>
    </PageTransition>
  );
}
