import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, FileUp, ScanSearch, ListChecks, UserCheck, UserPlus, FolderGit2, Eye, Sparkles, Bot, GitCompareArrows, MapPinned, BellRing, ShieldCheck, Minus, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { BlurText, DotField, Magnetic, Reveal, SplitText } from '../../components/fx';
import { BentoCard, CardSwap, GlareCard, InView, RotatingText, ScrollReveal, ScrollVelocity, StarBorder, StickySteps, Ticker } from '../../components/fx/interactive';
import { CandidateStepVisual, ExampleMatchCard, RecruiterStepVisual } from '../../components/illustrations/StepVisuals';
import { Tabs } from '../../components/ui/Feedback';
import { EvidenceTrace } from '../../components/illustrations/EvidenceTrace';
import { api } from '../../lib/api';
import { useDocumentTitle } from '../../lib/hooks';
import { AppDownload } from '../../components/AppDownload';

const candidateSteps = [
  { icon: <UserPlus />, title: 'Register', text: 'Create a free candidate account in under a minute.' },
  { icon: <UserCheck />, title: 'Complete your profile', text: 'Education, location and the kind of work you want.' },
  { icon: <FolderGit2 />, title: 'Add skills and projects', text: 'Describe what you built — that is the evidence recruiters see.' },
  { icon: <Eye />, title: 'Get discovered', text: 'Appear in shortlists when your experience proves a JD’s requirements.' },
];
const recruiterSteps = [
  { icon: <FileUp />, title: 'Upload a JD', text: 'PDF, DOCX, TXT or pasted text. No job posting to create.' },
  { icon: <ScanSearch />, title: 'AI analysis', text: 'Mandatory, preferred and optional requirements, ready for your review.' },
  { icon: <Sparkles />, title: 'Candidate matching', text: 'Every profile is checked requirement by requirement.' },
  { icon: <ListChecks />, title: 'Review the top 20', text: 'Only candidates who meet every mandatory requirement.' },
  { icon: <UserCheck />, title: 'Make the decision', text: 'Invite, select or reject. Candidates are notified instantly.' },
];

export default function Home() {
  useDocumentTitle('Smarter hiring with real candidate evidence');
  return (
    <>
      <Hero />
      <SkillMarquee />
      <HowItWorks />
      <Features />
      <ShortlistShowcase />
      <WhyDifferent />
      <Stats />
      <AppDownload />
      <ClosingCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_at_70%_40%,black,transparent_70%)]">
        <DotField />
      </div>
      <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-14 px-4 pb-28 pt-28 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-20">
        <div>
          <SplitText text="Smarter hiring starts with real candidate evidence." className="max-w-[16ch] text-[42px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[58px] lg:text-[66px]" />
          <BlurText
            delay={0.45}
            className="mt-6 max-w-[52ch] text-[17px] leading-relaxed text-body"
            text="An AI-powered recruitment platform that understands job requirements, analyzes real candidate experience, and discovers the most relevant talent through evidence-based matching."
          />
          <p className="mt-5 flex flex-wrap items-baseline gap-x-2 text-[17px] font-medium text-ink">
            Proof that comes from
            <RotatingText className="min-w-[9ch] text-brand-700" words={['projects', 'internships', 'certifications', 'resumes', 'GitHub work']} />
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Magnetic>
              <StarBorder>
                <Button size="lg" to="/register/candidate" icon={<UserPlus className="size-4" />} className="rounded-[10.5px]">
                  Join as candidate
                </Button>
              </StarBorder>
            </Magnetic>
            <Button size="lg" variant="secondary" to="/login?role=recruiter">
              Recruiter login
            </Button>
          </div>
          <ul className="mt-9 grid max-w-lg gap-2.5 text-[14px] text-body sm:grid-cols-2">
            {['No job postings to publish', 'Mandatory requirements never skipped', 'Every match traced to its source', 'Recruiter makes the final call'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check className="size-4 shrink-0 text-brand-600" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative lg:pl-4">
          <EvidenceTrace />
        </div>
      </div>
    </section>
  );
}

function SkillMarquee() {
  const row1 = ['React', 'Node.js', 'Python', 'Java', 'Spring Boot', 'AWS', 'Docker', 'Kubernetes', 'SQL', 'PostgreSQL', 'MongoDB', 'TypeScript'];
  const row2 = ['Machine Learning', 'Deep Learning', 'NLP', 'Data Analysis', 'Power BI', 'Django', 'FastAPI', 'Flutter', 'Android', 'Next.js', 'Tailwind CSS', 'Generative AI'];
  const pill = (t: string) => (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-[14px] text-body">
      <span className="size-1.5 rounded-full bg-brand-500" />
      {t}
    </span>
  );
  return (
    <section aria-label="Skills Hiremind traces to evidence" className="border-y border-line bg-white py-8">
      <p className="mb-5 text-center text-[13px] text-muted">Skills Hiremind recognises and traces back to real projects — scroll faster and watch it keep up</p>
      <div className="space-y-3">
        <ScrollVelocity items={row1.map(pill)} baseSpeed={36} />
        <ScrollVelocity items={row2.map(pill)} baseSpeed={36} reverse />
      </div>
    </section>
  );
}

function HowItWorks() {
  const [who, setWho] = useState<'recruiter' | 'candidate'>('recruiter');
  return (
    <section id="how-it-works" className="bg-mist/60 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <InView className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="text-[34px] font-semibold leading-tight sm:text-[42px]">Two sides, one shared source of truth</h2>
            <p className="mt-3 text-[16px] text-muted">Candidates describe what they have actually built. Recruiters bring an existing JD. Scroll to follow each workflow.</p>
          </div>
          <Tabs value={who} onChange={setWho} tabs={[{ value: 'recruiter', label: 'For recruiters' }, { value: 'candidate', label: 'For candidates' }]} />
        </InView>
        <div className="mt-12">
          {who === 'recruiter' ? (
            <StickySteps key="r" steps={recruiterSteps.map((s) => ({ title: s.title, text: s.text }))} renderVisual={(i) => <RecruiterStepVisual step={i} />} />
          ) : (
            <StickySteps key="c" steps={candidateSteps.map((s) => ({ title: s.title, text: s.text }))} renderVisual={(i) => <CandidateStepVisual step={i} />} />
          )}
        </div>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button to={who === 'recruiter' ? '/register/recruiter' : '/register/candidate'}>{who === 'recruiter' ? 'Start as a recruiter' : 'Create your candidate profile'}</Button>
          <Button variant="secondary" to={who === 'recruiter' ? '/for-recruiters' : '/for-candidates'}>
            Learn more
          </Button>
        </div>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: <ShieldCheck />, title: 'Evidence-based candidate matching', text: 'Each JD requirement is checked against projects, internships and certifications. You see the exact sentence that proves it.', big: true },
  { icon: <Sparkles />, title: 'Hidden candidate skill detection', text: 'Docker mentioned in a project but missing from the skills list? It is surfaced — clearly labelled as AI-inferred.' },
  { icon: <Bot />, title: 'AI recruiter assistant', text: 'Ask “candidates from Maharashtra with Python and ML”. See the filters it applied and the real profiles behind every answer.' },
  { icon: <GitCompareArrows />, title: 'Candidate comparison', text: 'Side-by-side requirements, evidence quality and gaps for two to six candidates.' },
  { icon: <MapPinned />, title: 'Regional candidate discovery', text: 'Explore talent by state, city and region across India, filtered by skills and experience.' },
  { icon: <BellRing />, title: 'Automated notifications', text: 'Shortlists, interview invitations and decisions reach candidates in real time.' },
  { icon: <Eye />, title: 'Transparent AI explanations', text: 'Every score breaks down into weighted parts. Missing requirements are always shown, never hidden.' },
];

function Features() {
  const [big, ...rest] = FEATURES;
  return (
    <section id="features" className="py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <InView className="max-w-2xl">
          <h2 className="text-[34px] font-semibold leading-tight sm:text-[42px]">Built around proof, not keywords</h2>
          <p className="mt-3 text-[16px] text-muted">Seven capabilities that change how a shortlist is made. Move your cursor across the cards.</p>
        </InView>
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <InView from="scale" className="md:col-span-2 lg:row-span-2">
            <BentoCard className="h-full">
              <GlareCard className="relative h-full rounded-[20px] bg-gradient-to-b from-brand-50/70 to-white p-7">
                <span className="flex size-11 items-center justify-center rounded-xl bg-brand-600 text-white [&_svg]:size-5">{big.icon}</span>
                <h3 className="mt-5 text-[26px] font-semibold">{big.title}</h3>
                <p className="mt-2 max-w-md text-[15px] text-muted">{big.text}</p>
                <div className="mt-6 space-y-2 rounded-xl border border-line bg-white p-4 text-[13px]">
                  <p className="font-medium text-ink">JD requirement: React</p>
                  <p className="text-muted">Project “E-commerce Application” — “Developed reusable React components.”</p>
                  <p className="flex items-center gap-1.5 text-brand-700">
                    <Check className="size-3.5" /> Project demonstration · repository link recorded (not auto-verified)
                  </p>
                </div>
              </GlareCard>
            </BentoCard>
          </InView>
          {rest.map((f, i) => (
            <InView key={f.title} delay={(i % 3) * 80} className={i >= 4 ? 'lg:col-span-2' : ''}>
              <BentoCard className="h-full p-6">
                <span className="relative z-10 flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 [&_svg]:size-5">{f.icon}</span>
                <h3 className="relative z-10 mt-5 text-[17px] font-semibold">{f.title}</h3>
                <p className="relative z-10 mt-2 text-[14px] text-muted">{f.text}</p>
              </BentoCard>
            </InView>
          ))}
        </div>
      </div>
    </section>
  );
}

function ShortlistShowcase() {
  return (
    <section className="overflow-hidden border-y border-line bg-mist/60 py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-4 sm:px-6 lg:grid-cols-2">
        <InView from="left">
          <h2 className="text-[34px] font-semibold leading-tight sm:text-[42px]">A shortlist that explains itself</h2>
          <p className="mt-4 text-[16px] text-muted">Every ranked candidate meets all mandatory requirements. Each tick links to the project, internship or certification behind it; anything only claimed is marked so you can probe it in the interview.</p>
          <ul className="mt-6 space-y-2.5 text-[15px]">
            {['Up to 20 candidates — fewer if fewer qualify', 'Weighted, transparent score breakdown', 'Claimed vs demonstrated, side by side'].map((t) => (
              <li key={t} className="flex items-center gap-2 text-ink">
                <Check className="size-4 text-brand-600" /> {t}
              </li>
            ))}
          </ul>
        </InView>
        <InView from="right" className="flex justify-center">
          <CardSwap className="h-[300px] w-full max-w-[380px] sm:mr-16">
            <ExampleMatchCard name="Candidate A" role="B.E. Computer Engineering · Pune" score={94} chips={[['React — 2 projects, 1 internship', 'ok'], ['Node.js — internship', 'ok'], ['AWS — certification + project', 'ok'], ['SQL — listed only', 'claim']]} />
            <ExampleMatchCard name="Candidate B" role="B.Tech Information Technology · Bengaluru" score={89} chips={[['React — project', 'ok'], ['REST APIs — internship', 'ok'], ['Docker — inferred from a project', 'ok'], ['TypeScript — listed only', 'claim']]} />
            <ExampleMatchCard name="Candidate C" role="MCA · Hyderabad" score={83} chips={[['Java — internship', 'ok'], ['Spring Boot — project', 'ok'], ['SQL — project', 'ok'], ['AWS — listed only', 'claim']]} />
          </CardSwap>
        </InView>
      </div>
    </section>
  );
}

function WhyDifferent() {
  const rows: [string, 'no' | 'partial', string][] = [
    ['Recruiter must publish a job post first', 'no', 'Upload the JD you already have'],
    ['Ranking by keyword overlap', 'no', 'Requirement-by-requirement evidence check'],
    ['Skills taken at face value', 'partial', 'Claimed vs demonstrated, clearly separated'],
    ['Unqualified profiles pad the list', 'no', 'Fewer than 20 if fewer truly qualify'],
    ['Opaque “match %”', 'no', 'Weighted breakdown and the source of each point'],
  ];
  return (
    <section id="why" className="py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal>
          <ScrollReveal text="Why recruiters switch from job portals" className="text-[34px] font-semibold leading-tight sm:text-[42px]" />
          <p className="mt-4 text-[16px] text-muted">Traditional portals make you post a job, wait for applications and trust what every CV claims. Hiremind starts from the JD you already have and searches profiles for proof.</p>
          <p className="mt-4 text-[16px] text-muted">The AI only recommends. Interviews, selections and rejections are always a recruiter’s decision.</p>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="overflow-hidden rounded-[18px] border border-line bg-white">
            <div className="grid grid-cols-2 border-b border-line bg-mist/70 px-5 py-3 text-[13px] font-medium text-muted">
              <span>Typical portal</span>
              <span className="text-brand-700">Hiremind</span>
            </div>
            {rows.map(([a, kind, b], i) => (
              <InView key={a} from="right" delay={i * 90} className="grid grid-cols-2 gap-4 border-b border-line px-5 py-4 last:border-0">
                <span className="flex gap-2 text-[14px] text-muted">
                  {kind === 'no' ? <X className="mt-0.5 size-4 shrink-0 text-miss-600" /> : <Minus className="mt-0.5 size-4 shrink-0 text-claim-600" />}
                  {a}
                </span>
                <span className="flex gap-2 text-[14px] font-medium text-ink">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  {b}
                </span>
              </InView>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Stats() {
  const [s, setS] = useState<{ candidates: number; skills: number; evidence: number; matches: number; regions: number } | null>(null);
  useEffect(() => {
    api.get<typeof s>('/stats').then(setS).catch(() => setS(null));
  }, []);
  const items = [
    { label: 'Registered candidates', value: s?.candidates },
    { label: 'Skills on profiles', value: s?.skills },
    { label: 'Evidence links traced', value: s?.evidence },
    { label: 'Eligible matches made', value: s?.matches },
    { label: 'Indian states represented', value: s?.regions },
  ];
  return (
    <section id="stats" className="py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-[28px] font-semibold sm:text-[34px]">The platform today</h2>
          <p className="text-[13px] text-muted">{s ? 'Live counts from the Hiremind database' : 'Connecting to the platform…'}</p>
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-[18px] border border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
          {items.map((it, i) => (
            <InView key={it.label} from="up" delay={i * 90} className="bg-white p-6">
              <dd className="font-display text-[34px] font-semibold text-ink">{it.value === undefined ? '—' : <Ticker value={it.value} />}</dd>
              <dt className="mt-1 text-[13.5px] text-muted">{it.label}</dt>
            </InView>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="px-4 pb-20 sm:px-6">
      <Reveal className="relative mx-auto max-w-7xl overflow-hidden rounded-[26px] bg-ink px-6 py-14 text-white sm:px-14">
        <div className="absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent)]">
          <DotField gap={22} />
        </div>
        <div className="relative max-w-xl">
          <h2 className="text-[32px] font-semibold leading-tight text-white sm:text-[40px]">Bring a JD. Leave with a shortlist you can defend.</h2>
          <p className="mt-3 text-[16px] text-white/70">Free for candidates. Recruiters can analyze their first JD in minutes.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" to="/register/recruiter" className="bg-white !text-ink hover:bg-brand-50">
              Start as a recruiter
            </Button>
            <Button size="lg" variant="ghost" to="/register/candidate" className="text-white hover:bg-white/10 hover:text-white">
              I’m a candidate
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
