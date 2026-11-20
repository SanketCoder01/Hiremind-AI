/**
 * Small illustrative UI panels used by the pinned "How it works" scroll story.
 * They show what each step looks like in the product (labelled as examples).
 */
import type { ReactNode } from 'react';
import { FileText, Upload, Check, CircleDashed, AlertCircle, Sparkles, UserCheck, CalendarCheck, PartyPopper, FolderGit2, Briefcase, GraduationCap, Eye, Bell, MapPin } from 'lucide-react';

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="tl-float rounded-[22px] border border-line bg-white p-5 shadow-[var(--shadow-lift)]">
      <div className="mb-4 flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="ml-3 text-[12px] text-muted">{title}</span>
      </div>
      {children}
    </div>
  );
}
const Row = ({ icon, label, right, tone = 'brand' }: { icon: ReactNode; label: string; right?: ReactNode; tone?: 'brand' | 'claim' | 'miss' }) => (
  <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5">
    <span className={`flex size-8 items-center justify-center rounded-lg [&_svg]:size-4 ${tone === 'brand' ? 'bg-brand-50 text-brand-700' : tone === 'claim' ? 'bg-claim-50 text-claim-600' : 'bg-miss-50 text-miss-600'}`}>{icon}</span>
    <span className="flex-1 text-[13.5px] text-ink">{label}</span>
    {right}
  </div>
);

export function RecruiterStepVisual({ step }: { step: number }) {
  switch (step) {
    case 0:
      return (
        <Frame title="Upload job description">
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/40 px-6 py-10 text-center">
            <Upload className="size-7 text-brand-600" />
            <p className="mt-3 font-medium text-ink">frontend-engineer-jd.pdf</p>
            <div className="mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-white">
              <div className="h-full w-full origin-left animate-[tl-grow_1.6s_ease-out_both] bg-brand-500" />
            </div>
            <p className="mt-2 text-[12px] text-muted">PDF · DOCX · TXT or pasted text</p>
          </div>
        </Frame>
      );
    case 1:
      return (
        <Frame title="AI JD analysis — review before matching">
          <p className="mb-2 text-[12px] font-medium text-muted">Mandatory</p>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {['React', 'TypeScript', 'REST APIs', 'B.Tech CS/IT', 'Pune · Hybrid'].map((t, i) => (
              <span key={t} className="tl-rotate-in rounded-md bg-ink px-2 py-1 text-[12px] text-white" style={{ animationDelay: `${i * 90}ms` }}>
                {t}
              </span>
            ))}
          </div>
          <p className="mb-2 text-[12px] font-medium text-muted">Preferred</p>
          <div className="flex flex-wrap gap-1.5">
            {['AWS', 'Docker', 'Next.js'].map((t, i) => (
              <span key={t} className="tl-rotate-in rounded-md bg-[#eef3fb] px-2 py-1 text-[12px] text-[#2b5aa6]" style={{ animationDelay: `${500 + i * 90}ms` }}>
                {t}
              </span>
            ))}
          </div>
        </Frame>
      );
    case 2:
      return (
        <Frame title="Checking evidence, requirement by requirement">
          <div className="space-y-2">
            <Row icon={<FolderGit2 />} label="React — project “Storefront”" right={<Check className="size-4 text-brand-600" />} />
            <Row icon={<Briefcase />} label="REST APIs — internship" right={<Check className="size-4 text-brand-600" />} />
            <Row icon={<Sparkles />} label="Docker — inferred from a project" right={<span className="text-[11px] text-brand-700">AI-inferred</span>} />
            <Row icon={<CircleDashed />} label="TypeScript — listed only" tone="claim" right={<span className="text-[11px] text-claim-600">claimed</span>} />
          </div>
        </Frame>
      );
    case 3:
      return (
        <Frame title="Shortlist — only candidates meeting every mandatory requirement">
          <div className="space-y-2">
            {[94, 89, 83].map((s, i) => (
              <div key={s} className="tl-rotate-in flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5" style={{ animationDelay: `${i * 120}ms` }}>
                <span className="w-6 font-display text-[15px] font-semibold text-muted">#{i + 1}</span>
                <span className="size-8 rounded-full bg-brand-50" />
                <span className="h-2.5 flex-1 rounded bg-mist-2" />
                <span className="rounded-lg bg-brand-600 px-2 py-0.5 font-display text-[13px] font-semibold text-white">{s}</span>
              </div>
            ))}
            <Row icon={<AlertCircle />} tone="miss" label="Missing a mandatory skill — never ranked" />
          </div>
        </Frame>
      );
    default:
      return (
        <Frame title="Your decision">
          <div className="grid grid-cols-3 gap-2">
            {[
              [<UserCheck key="a" />, 'Shortlist'],
              [<CalendarCheck key="b" />, 'Interview'],
              [<PartyPopper key="c" />, 'Select'],
            ].map(([icon, label]) => (
              <div key={label as string} className="flex flex-col items-center gap-2 rounded-xl border border-line py-4 text-[13px] text-ink [&_svg]:size-5 [&_svg]:text-brand-600">
                {icon}
                {label}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-[13px] text-brand-800">
            <Bell className="size-4" /> Candidate notified instantly
          </div>
        </Frame>
      );
  }
}

export function CandidateStepVisual({ step }: { step: number }) {
  switch (step) {
    case 0:
      return (
        <Frame title="Create your account">
          <div className="space-y-2.5">
            {['Full name', 'Email', 'Password'].map((l) => (
              <div key={l}>
                <p className="mb-1 text-[12px] text-muted">{l}</p>
                <div className="h-9 rounded-lg border border-line bg-mist/50" />
              </div>
            ))}
            <div className="mt-2 h-10 rounded-xl bg-brand-600" />
          </div>
        </Frame>
      );
    case 1:
      return (
        <Frame title="Complete your profile">
          <div className="space-y-2">
            <Row icon={<GraduationCap />} label="B.Tech — Computer Engineering" right={<Check className="size-4 text-brand-600" />} />
            <Row icon={<MapPin />} label="Pune, Maharashtra · open to hybrid" right={<Check className="size-4 text-brand-600" />} />
            <div className="pt-2">
              <div className="flex justify-between text-[12px] text-muted">
                <span>Profile completion</span>
                <span>80%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-mist-2">
                <div className="h-full w-[80%] origin-left animate-[tl-grow_1.4s_ease-out_both] rounded-full bg-brand-500" />
              </div>
            </div>
          </div>
        </Frame>
      );
    case 2:
      return (
        <Frame title="Add projects and internships">
          <div className="rounded-xl border border-line p-3.5">
            <p className="font-medium text-ink">Workout planner API</p>
            <p className="mt-1 text-[13px] text-body">
              Built a Node.js API and <mark className="rounded bg-brand-100 px-0.5 text-brand-900">containerized it with Docker</mark>, deployed on <mark className="rounded bg-brand-100 px-0.5 text-brand-900">AWS EC2</mark>.
            </p>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[12.5px] text-brand-700">
            <Sparkles className="size-4" /> Docker and AWS detected as demonstrated skills
          </div>
        </Frame>
      );
    default:
      return (
        <Frame title="Get discovered">
          <div className="space-y-2">
            <Row icon={<Eye />} label="Your profile appeared in a shortlist" />
            <Row icon={<Bell />} label="You have been shortlisted" />
            <Row icon={<CalendarCheck />} label="Interview scheduled — Thu, 11:30" />
          </div>
        </Frame>
      );
  }
}

export function ExampleMatchCard({ name, role, score, chips }: { name: string; role: string; score: number; chips: [string, 'ok' | 'claim'][] }) {
  return (
    <div className="h-full rounded-[22px] border border-line bg-white p-5 shadow-[var(--shadow-lift)]">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-brand-50 font-display font-semibold text-brand-800">
          {name
            .split(' ')
            .map((p) => p[0])
            .join('')}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{name}</p>
          <p className="text-[12.5px] text-muted">{role}</p>
        </div>
        <span className="rounded-lg bg-brand-600 px-2.5 py-1 font-display text-[16px] font-semibold text-white">{score}</span>
      </div>
      <div className="mt-4 space-y-1.5">
        {chips.map(([c, k]) => (
          <div key={c} className="flex items-center gap-2 text-[13px]">
            {k === 'ok' ? <Check className="size-3.5 text-brand-600" /> : <CircleDashed className="size-3.5 text-claim-600" />}
            <span className={k === 'ok' ? 'text-ink' : 'text-claim-600'}>{c}</span>
          </div>
        ))}
      </div>
      <p className="mt-4 flex items-center gap-1.5 border-t border-line pt-3 text-[12px] text-muted">
        <FileText className="size-3.5" /> Example — every point links to its source
      </p>
    </div>
  );
}
