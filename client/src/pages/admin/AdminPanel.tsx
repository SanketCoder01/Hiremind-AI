/**
 * Private admin panel. It is not linked from anywhere in the app: open /admin-hiremind directly
 * and enter the passcode set as ADMIN_KEY in server/.env. Data refreshes every 5 seconds.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, GraduationCap, BadgeCheck, UserX, Percent, FileText, ListChecks, CalendarClock, LogOut, Lock, ShieldCheck, MessageSquare } from 'lucide-react';
import { Card, CardHeader, Spinner } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { ColumnChart, DonutChart } from '../../components/charts';
import { useDocumentTitle } from '../../lib/hooks';
import { cn, timeAgo } from '../../lib/utils';
import { apiUrl } from '../../lib/native';

const KEY = 'hiremind-admin-key';
const REFRESH_MS = 5000;

interface Stats {
  generatedAt: string;
  totals: {
    users: number; students: number; recruiters: number; companies: number; placed: number; notPlaced: number; placedOpenToOffers: number;
    hiddenProfiles: number; verifiedEmails: number; jds: number; shortlists: number; interviews: number; messages: number;
  };
  placementRate: number;
  signups: { date: string; label: string; students: number; companies: number }[];
  studentsByState: { name: string; value: number }[];
  studentsByRegion: { name: string; value: number }[];
  placementsByCompany: { name: string; value: number }[];
  pipeline: { name: string; value: number }[];
  recentPlacements: { candidate: string; company: string; jobTitle: string | null; at: string }[];
  recentSignups: { name: string; role: 'candidate' | 'recruiter'; company: string | null; at: string; placed: boolean }[];
  companies: { name: string; recruiter: string; industry: string | null; joined: string; hires: number }[];
}

async function fetchStats(key: string): Promise<Stats> {
  const res = await fetch(apiUrl('/api/admin/stats'), { headers: { 'x-admin-key': key } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(j.error || `Request failed (${res.status})`), { status: res.status });
  return j as Stats;
}

function Stat({ icon, label, value, hint, tone = 'brand' }: { icon: ReactNode; label: string; value: ReactNode; hint?: string; tone?: 'brand' | 'blue' | 'amber' | 'rose' }) {
  const tones = { brand: 'bg-brand-50 text-brand-700', blue: 'bg-[#eaf1fb] text-[#2b6cc4]', amber: 'bg-[#fbf3e3] text-[#a06d0a]', rose: 'bg-[#fbecef] text-[#b0405b]' };
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted">{label}</p>
        <span className={cn('flex size-8 items-center justify-center rounded-lg [&_svg]:size-4', tones[tone])}>{icon}</span>
      </div>
      <p className="mt-3 font-display text-[30px] font-semibold leading-none tabular-nums text-ink">{value}</p>
      {hint && <p className="mt-2 text-[12.5px] text-muted">{hint}</p>}
    </Card>
  );
}

function SignupTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-[12.5px] shadow-[var(--shadow-lift)]">
      <p className="font-medium text-ink">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="text-muted">
          {p.name}: <span className="font-medium text-ink">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

function Login({ onOk }: { onOk: (key: string) => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await fetchStats(key.trim());
      onOk(key.trim());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-mist px-4">
      <Card className="w-full max-w-sm p-7">
        <span className="flex size-11 items-center justify-center rounded-xl bg-ink text-white">
          <Lock className="size-5" />
        </span>
        <h1 className="mt-4 text-[22px] font-semibold">Hiremind admin</h1>
        <p className="mt-1 text-[13.5px] text-muted">Enter the admin passcode (ADMIN_KEY in server/.env).</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Input type="password" label="Passcode" value={key} onChange={(e) => setKey(e.target.value)} autoFocus required error={error || undefined} />
          <Button type="submit" loading={busy} className="w-full">
            Open dashboard
          </Button>
        </form>
      </Card>
    </div>
  );
}

export default function AdminPanel() {
  useDocumentTitle('Admin');
  const [key, setKey] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(KEY);
    } catch {
      return null;
    }
  });
  const [data, setData] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const [, tick] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setKey(null);
    setData(null);
  }, []);

  const load = useCallback(async () => {
    if (!key) return;
    try {
      const s = await fetchStats(key);
      setData(s);
      setError('');
      setLive(true);
    } catch (e) {
      setLive(false);
      if ((e as any).status === 401) return logout();
      setError((e as Error).message);
    }
  }, [key, logout]);

  useEffect(() => {
    if (!key) return;
    load();
    timer.current = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_MS);
    const clock = setInterval(() => tick((n) => n + 1), 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
      clearInterval(clock);
    };
  }, [key, load]);

  if (!key)
    return (
      <Login
        onOk={(k) => {
          try {
            sessionStorage.setItem(KEY, k);
          } catch {
            /* ignore */
          }
          setKey(k);
        }}
      />
    );

  if (!data)
    return <div className="flex min-h-screen items-center justify-center">{error ? <p className="text-miss-600">{error}</p> : <Spinner />}</div>;

  const t = data.totals;
  const secondsAgo = Math.max(0, Math.round((Date.now() - new Date(data.generatedAt).getTime()) / 1000));

  return (
    <div className="min-h-screen bg-mist">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-white/10">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <p className="font-display text-[18px] font-semibold leading-tight">Hiremind admin</p>
              <p className="text-[12.5px] text-white/60">Platform-wide numbers · read-only</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={cn('inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px]', live ? 'bg-brand-500/20 text-brand-100' : 'bg-white/10 text-white/70')}>
              <span className={cn('size-2 rounded-full', live ? 'animate-pulse bg-brand-300' : 'bg-white/40')} />
              {live ? `Live · updated ${secondsAgo}s ago` : 'Reconnecting…'}
            </span>
            <button onClick={logout} className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-[13px] hover:bg-white/10">
              <LogOut className="size-4" /> Lock
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-5 py-6">
        {error && <p className="rounded-lg bg-miss-50 px-4 py-2 text-[13.5px] text-miss-600">{error}</p>}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <Stat icon={<Building2 />} label="Companies registered" value={t.companies} hint={`${t.recruiters} recruiter account${t.recruiters === 1 ? '' : 's'}`} tone="blue" />
          <Stat icon={<GraduationCap />} label="Students registered" value={t.students} hint={`${t.hiddenProfiles} hidden profile${t.hiddenProfiles === 1 ? '' : 's'}`} />
          <Stat icon={<BadgeCheck />} label="Students placed" value={t.placed} hint={`${t.placedOpenToOffers} still open to offers`} />
          <Stat icon={<UserX />} label="Not placed yet" value={t.notPlaced} tone="amber" />
          <Stat icon={<Percent />} label="Placement rate" value={`${data.placementRate}%`} hint="Placed ÷ registered students" tone="rose" />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat icon={<FileText />} label="JDs uploaded" value={t.jds} />
          <Stat icon={<ListChecks />} label="Shortlists generated" value={t.shortlists} />
          <Stat icon={<CalendarClock />} label="Interviews" value={t.interviews} />
          <Stat icon={<MessageSquare />} label="Messages sent" value={t.messages} />
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Card>
            <CardHeader title="New sign-ups" description="Students and companies per day, last 14 days" />
            <div className="px-3 py-4">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.signups} margin={{ left: -12, right: 8, top: 8 }} barGap={2}>
                  <CartesianGrid stroke="var(--color-line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} interval={1} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} width={40} />
                  <Tooltip cursor={{ fill: 'var(--color-mist)' }} content={<SignupTip />} />
                  <Legend iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12.5 }} />
                  <Bar dataKey="students" name="Students" fill="#12866f" radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="companies" name="Companies" fill="#2b6cc4" radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <CardHeader title="Placement status" description="All registered students" />
            <div className="px-5 py-4">
              <DonutChart
                data={[
                  { name: 'Not placed yet', value: t.notPlaced },
                  { name: 'Placed · open to offers', value: t.placedOpenToOffers },
                  { name: 'Placed · not looking', value: t.placed - t.placedOpenToOffers },
                ]}
                colors={{ 'Not placed yet': '#2b6cc4', 'Placed · open to offers': '#12866f', 'Placed · not looking': '#c98a12' }}
                unit="students"
                centerLabel="students"
                height={180}
              />
            </div>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Students by region" />
            <div className="px-5 py-4">
              <DonutChart data={data.studentsByRegion} unit="students" centerLabel="students" height={170} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Students by state" description="Top 12 states" />
            <div className="px-3 py-4">
              <ColumnChart data={data.studentsByState.map((s) => ({ name: s.name.length > 10 ? s.name.slice(0, 9) + '…' : s.name, value: s.value }))} unit="students" />
            </div>
          </Card>
          <Card>
            <CardHeader title="Hires by company" description="Students marked Selected" />
            <div className="px-3 py-4">
              <ColumnChart data={data.placementsByCompany.map((s) => ({ name: s.name.length > 10 ? s.name.slice(0, 9) + '…' : s.name, value: s.value }))} unit="hires" color="#2b6cc4" />
            </div>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Recent placements" />
            <ul className="divide-y divide-line">
              {data.recentPlacements.map((p, i) => (
                <li key={i} className="px-5 py-3">
                  <p className="text-[14px] font-medium text-ink">{p.candidate}</p>
                  <p className="text-[12.5px] text-muted">
                    {p.company}
                    {p.jobTitle ? ` · ${p.jobTitle}` : ''} · {timeAgo(p.at)}
                  </p>
                </li>
              ))}
              {!data.recentPlacements.length && <li className="px-5 py-8 text-center text-[13.5px] text-muted">No placements yet.</li>}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Latest sign-ups" />
            <ul className="divide-y divide-line">
              {data.recentSignups.map((u, i) => (
                <li key={i} className="flex items-center gap-3 px-5 py-3">
                  <span className={cn('flex size-8 items-center justify-center rounded-lg [&_svg]:size-4', u.role === 'recruiter' ? 'bg-[#eaf1fb] text-[#2b6cc4]' : 'bg-brand-50 text-brand-700')}>
                    {u.role === 'recruiter' ? <Building2 /> : <GraduationCap />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{u.name}</p>
                    <p className="text-[12.5px] text-muted">
                      {u.role === 'recruiter' ? `Recruiter${u.company ? ` · ${u.company}` : ''}` : u.placed ? 'Student · placed' : 'Student'} · {timeAgo(u.at)}
                    </p>
                  </div>
                </li>
              ))}
              {!data.recentSignups.length && <li className="px-5 py-8 text-center text-[13.5px] text-muted">No users yet.</li>}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Companies" description="Sorted by hires" />
            <ul className="divide-y divide-line">
              {data.companies.map((c, i) => (
                <li key={i} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{c.name}</p>
                    <p className="text-[12.5px] text-muted">
                      {c.recruiter}
                      {c.industry ? ` · ${c.industry}` : ''} · joined {timeAgo(c.joined)}
                    </p>
                  </div>
                  <span className="rounded-md bg-mist px-2 py-0.5 text-[12.5px] font-medium tabular-nums text-ink">{c.hires} hired</span>
                </li>
              ))}
              {!data.companies.length && <li className="px-5 py-8 text-center text-[13.5px] text-muted">No companies yet.</li>}
            </ul>
          </Card>
        </div>
      </main>
    </div>
  );
}
