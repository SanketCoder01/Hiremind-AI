import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, FolderGit2, Briefcase, Award, Lock, EyeOff, Bell, FileUp, ScanSearch, Scale, ShieldCheck, Mail, MapPin, Send, Compass } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input, Textarea } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Overlay';
import { Reveal, SplitText } from '../../components/fx';
import { FloatingSkills, InView } from '../../components/fx/interactive';
import { api, ApiError } from '../../lib/api';
import { useDocumentTitle } from '../../lib/hooks';

function PageHero({ title, lead, children }: { title: string; lead: string; children?: ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-mist/60">
      <FloatingSkills lanes={[8, 80, 90]} className="opacity-60" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <SplitText as="h1" text={title} className="max-w-[22ch] text-[38px] font-semibold leading-[1.05] tracking-[-0.025em] sm:text-[52px]" />
        <p className="mt-5 max-w-[60ch] text-[17px] text-body">{lead}</p>
        {children}
      </div>
    </section>
  );
}

function Point({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <InView from="up" className="flex gap-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 [&_svg]:size-5">{icon}</span>
      <div>
        <h3 className="text-[17px] font-semibold">{title}</h3>
        <p className="mt-1 text-[14.5px] text-muted">{children}</p>
      </div>
    </InView>
  );
}

export function ForCandidates() {
  useDocumentTitle('For candidates');
  return (
    <>
      <PageHero title="Let your work speak before you do" lead="Recruiters on Hiremind never post jobs — they search for evidence. The more clearly you describe what you built, the more often you appear in shortlists.">
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" to="/register/candidate">
            Create a free profile
          </Button>
          <Button size="lg" variant="secondary" to="/login">
            Log in
          </Button>
        </div>
      </PageHero>
      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2">
        <Reveal className="space-y-8">
          <Point icon={<FolderGit2 />} title="Projects are your strongest evidence">Write what you did and with which technologies. “Deployed the API on AWS EC2” counts as proof of AWS; a skill tag alone counts as a claim.</Point>
          <Point icon={<Briefcase />} title="Internships carry the most weight">Responsibilities and achievements from internships are treated as professional experience.</Point>
          <Point icon={<Award />} title="Certifications back up your claims">Add credential IDs and verification links. Recruiters see them clearly labelled as provided, not auto-verified.</Point>
        </Reveal>
        <Reveal delay={0.1} className="space-y-8">
          <Point icon={<EyeOff />} title="You control visibility">Hide your profile at any time. Hidden profiles never appear in searches or AI matching.</Point>
          <Point icon={<Lock />} title="Private details stay private">Recruiters never see your phone number, email, gender or date of birth, and these are never used for ranking.</Point>
          <Point icon={<Bell />} title="Know where you stand">Shortlists, interview invitations and decisions arrive as real-time notifications and messages.</Point>
        </Reveal>
      </section>
    </>
  );
}

export function ForRecruiters() {
  useDocumentTitle('For recruiters');
  const steps = [
    ['Extract', 'Text is read from your PDF, DOCX or TXT file (or pasted text).'],
    ['Structure', 'The AI separates mandatory, preferred and optional requirements: skills, education, experience, location, certifications.'],
    ['Review', 'You edit anything the AI got wrong before matching runs.'],
    ['Gate', 'Candidates missing any mandatory requirement are excluded — similarity scores cannot compensate.'],
    ['Score', 'Eligible candidates are ranked by a transparent, weighted score built from evidence strength.'],
    ['Explain', 'Every requirement shows its evidence: project, internship, certification, resume or claim.'],
  ];
  return (
    <>
      <PageHero title="Upload the JD you already have" lead="Hiremind reads it, finds candidates whose experience proves the requirements and returns up to 20 eligible profiles — with the reasons.">
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" to="/register/recruiter" icon={<FileUp className="size-4" />}>
            Create a recruiter account
          </Button>
          <Button size="lg" variant="secondary" to="/login?role=recruiter">
            Recruiter login
          </Button>
        </div>
      </PageHero>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <h2 className="text-[30px] font-semibold">How a shortlist is made</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {steps.map(([t, d], i) => (
            <Reveal key={t} delay={i * 0.04}>
              <li className="h-full rounded-[18px] border border-line bg-white p-6">
                <span className="font-display text-[14px] font-semibold text-brand-700">Step {i + 1}</span>
                <h3 className="mt-1 text-[19px] font-semibold">{t}</h3>
                <p className="mt-1.5 text-[14.5px] text-muted">{d}</p>
              </li>
            </Reveal>
          ))}
        </ol>
        <div className="mt-12 grid gap-8 rounded-[22px] border border-line bg-mist/60 p-8 lg:grid-cols-3">
          <Point icon={<ScanSearch />} title="Hidden skills, labelled">Skills demonstrated in projects but missing from a profile are surfaced as AI-inferred.</Point>
          <Point icon={<Scale />} title="Fair by design">Gender, age and other protected characteristics are not part of the matching input.</Point>
          <Point icon={<ShieldCheck />} title="You decide">The AI recommends and explains. Status changes always need your confirmation.</Point>
        </div>
      </section>
    </>
  );
}

export function About() {
  useDocumentTitle('About us');
  return (
    <>
      <PageHero title="We think a shortlist should come with receipts" lead="Hiremind started as a final-year engineering project with a simple frustration: hiring tools rank people by how well their CV repeats a JD's keywords, not by what they have actually done." />
      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr]">
        <Reveal className="space-y-5 text-[16px] leading-relaxed">
          <p>Students and early-career engineers across India build impressive projects and internships, yet keyword filters overlook them when a skill isn’t typed into the right box. Recruiters, meanwhile, spend hours writing job posts and reading CVs that all claim the same things.</p>
          <p>Hiremind flips the process. Recruiters bring an existing job description. Our AI turns it into structured requirements, checks every candidate’s projects, internships, certifications and resume for proof, and explains each recommendation in plain language.</p>
          <p>We hold ourselves to three rules: never invent evidence, never let a high similarity score hide a missing mandatory requirement, and never take the final decision away from a human.</p>
        </Reveal>
        <Reveal delay={0.1} className="space-y-3">
          {['Evidence before keywords', 'Transparency over black-box scores', 'Fairness by excluding protected characteristics', 'Privacy controls owned by candidates', 'Humans make hiring decisions'].map((v) => (
            <div key={v} className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3.5 text-[15px] text-ink">
              <Check className="size-4 text-brand-600" />
              {v}
            </div>
          ))}
        </Reveal>
      </section>
    </>
  );
}

export function Contact() {
  useDocumentTitle('Contact');
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = 'Please enter your name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Enter a valid email';
    if (form.message.trim().length < 10) errs.message = 'Message should be at least 10 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSending(true);
    try {
      await api.post('/contact', form);
      setSent(true);
      toast.success('Message sent', 'We usually reply within two working days.');
    } catch (err) {
      const e2 = err as ApiError;
      setErrors(e2.fields || {});
      toast.error('Could not send message', e2.message);
    } finally {
      setSending(false);
    }
  };
  return (
    <>
      <PageHero title="Talk to the Hiremind team" lead="Questions about matching, privacy or using Hiremind at your college or company? Send us a note." />
      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-6">
          <Point icon={<Mail />} title="Email">support@hiremind.app</Point>
          <Point icon={<MapPin />} title="Office">Pune, Maharashtra, India</Point>
          <Point icon={<ShieldCheck />} title="Privacy requests">Candidates can export or delete their data from Account settings at any time.</Point>
        </div>
        <div className="rounded-[22px] border border-line bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
          {sent ? (
            <div className="py-10 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Check className="size-6" />
              </span>
              <h2 className="mt-4 text-[22px] font-semibold">Thanks, {form.name.split(' ')[0]}</h2>
              <p className="mt-1 text-muted">Your message reached us. We’ll reply to {form.email}.</p>
              <Button variant="secondary" className="mt-6" onClick={() => (setSent(false), setForm({ name: '', email: '', subject: '', message: '' }))}>
                Send another message
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
              <Input label="Your name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
              <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} />
              <Input label="Subject" wrapperClass="sm:col-span-2" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
              <Textarea label="Message" required wrapperClass="sm:col-span-2" rows={6} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} error={errors.message} />
              <div className="sm:col-span-2">
                <Button type="submit" size="lg" loading={sending} icon={<Send className="size-4" />}>
                  Send message
                </Button>
              </div>
            </form>
          )}
        </div>
      </section>
    </>
  );
}

function Legal({ title, updated, sections }: { title: string; updated: string; sections: [string, string][] }) {
  useDocumentTitle(title);
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-[40px] font-semibold">{title}</h1>
      <p className="mt-2 text-[14px] text-muted">Last updated {updated}</p>
      <div className="mt-10 space-y-8">
        {sections.map(([h, b]) => (
          <section key={h}>
            <h2 className="text-[20px] font-semibold">{h}</h2>
            <p className="mt-2 text-[15.5px] leading-relaxed">{b}</p>
          </section>
        ))}
      </div>
    </article>
  );
}

export const Privacy = () => (
  <Legal
    title="Privacy policy"
    updated="17 November 2026"
    sections={[
      ['What we collect', 'Account details (name, email, password hash), the profile information you choose to add (education, skills, projects, internships, certifications, links, resume) and recruiter activity such as job descriptions and shortlists.'],
      ['How matching uses your data', 'The matching engine reads your profile and resume text to find evidence for job requirements. Gender, date of birth, phone number and email are never used for matching or ranking and are not shown to recruiters.'],
      ['Who can see your profile', 'Signed-in recruiters can view visible candidate profiles. You can hide your profile at any time; hidden profiles are excluded from search and matching. Recruiter notes are private to the recruiter.'],
      ['Storage and security', 'Data is stored in a managed PostgreSQL database and files in private storage buckets (Supabase). Sign-in is handled by Supabase Auth, so Hiremind never stores your password. Access is enforced on the server and by row-level security in the database.'],
      ['Your rights', 'You can edit or delete any profile section, remove your resume, or delete your account and all associated data from Account settings.'],
      ['Contact', 'Email support@hiremind.app for privacy questions.'],
    ]}
  />
);

export const Terms = () => (
  <Legal
    title="Terms and conditions"
    updated="17 November 2026"
    sections={[
      ['Using Hiremind', 'You must provide accurate information. Candidates are responsible for the truthfulness of their profiles; recruiters for the lawful use of candidate data.'],
      ['AI recommendations', 'Matching scores, inferred skills and explanations are recommendations generated from the data available. They can be incomplete or wrong. Recruiters make all hiring decisions.'],
      ['External links', 'Links to repositories, portfolios and credentials are provided by candidates and are not automatically verified by Hiremind.'],
      ['Acceptable use', 'Do not scrape the platform, upload unlawful content, or use candidate data for purposes other than recruitment.'],
      ['Termination', 'We may suspend accounts that violate these terms. You can delete your account at any time.'],
    ]}
  />
);

export function NotFound() {
  useDocumentTitle('Page not found');
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-28 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <Compass className="size-7" />
      </span>
      <h1 className="mt-6 text-[34px] font-semibold">This page doesn’t exist</h1>
      <p className="mt-2 text-muted">The link may be broken or the page may have moved.</p>
      <div className="mt-8 flex gap-3">
        <Button to="/">Go to home</Button>
        <Link to="/contact" className="inline-flex h-10 items-center px-4 text-[14px] font-medium text-brand-700 hover:underline">
          Contact support
        </Link>
      </div>
    </div>
  );
}
