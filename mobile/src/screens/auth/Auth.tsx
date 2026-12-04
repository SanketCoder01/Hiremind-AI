/** Onboarding, role choice, login, sign-up, forgot password and "check your email". */
import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { ArrowRight, Briefcase, GraduationCap, Mail, Lock, User as UserIcon, Building2, BadgeCheck, Sparkles, ShieldCheck, FileSearch, MailCheck, Github, Trophy, Search, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useNav, type Params } from '../../lib/nav';
import { errMsg, ApiError } from '../../lib/api';
import { haptic, isNative } from '../../lib/env';
import { cn } from '../../lib/utils';
import type { Role } from '../../lib/types';
import { Button } from '../../ui/core';
import { Input, Segmented } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { AppMark, Wordmark } from '../../ui/Brand';
import { useToast } from '../../ui/Sheet';
import { forgetLogin, getSavedEmail, getSavedLogin, saveLogin, type SavedLogin } from '../../lib/credentials';
import { takeLastDeepLink, useDeepLink, type DeepLink } from '../../lib/deeplink';
import { Avatar } from '../../ui/core';

const OB_KEY = 'hiremind-onboarded';
export const hasOnboarded = () => {
  try {
    return localStorage.getItem(OB_KEY) === '1';
  } catch {
    return false;
  }
};
const markOnboarded = () => {
  try {
    localStorage.setItem(OB_KEY, '1');
  } catch {
    /* ignore */
  }
};

// ---------------------------------------------------------------- Onboarding
const SLIDES = [
  {
    title: 'Hiring based on real proof',
    text: 'Hiremind reads projects, internships and GitHub — not just keywords — to match the right people to the right roles.',
    art: 'proof',
  },
  {
    title: 'Candidates get discovered',
    text: 'Build your profile once, auto-fill it from your resume, and get matched to jobs that fit what you have actually built.',
    art: 'candidate',
  },
  {
    title: 'Recruiters shortlist in minutes',
    text: 'Upload a job description and get an explained, evidence-backed shortlist — then message and schedule interviews on the go.',
    art: 'recruiter',
  },
] as const;

function FloatCard({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay, type: 'spring', stiffness: 220, damping: 18 }} className={cn('absolute rounded-2xl bg-white p-3 shadow-[0_14px_40px_-12px_rgba(10,18,64,.28)]', className)}>
      <div className="floaty" style={{ animationDelay: `${delay * 2}s` }}>
        {children}
      </div>
    </motion.div>
  );
}

function SlideArt({ kind }: { kind: (typeof SLIDES)[number]['art'] }) {
  return (
    <div className="relative mx-auto h-[300px] w-full max-w-[340px]">
      <div className="absolute inset-x-6 inset-y-4 rounded-[44px] bg-gradient-to-br from-blue-50 via-white to-violet-50" />
      <motion.div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}>
        <div className="overflow-hidden rounded-[30px] shadow-[0_24px_50px_-18px_rgba(23,103,240,.6)]">
          <AppMark size={112} />
        </div>
      </motion.div>
      {kind === 'proof' && (
        <>
          <FloatCard className="left-0 top-6" delay={0.15}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <Github className="size-4" /> Repo verified <BadgeCheck className="size-4 text-good" />
            </div>
          </FloatCard>
          <FloatCard className="right-0 top-24" delay={0.3}>
            <p className="text-[11px] font-medium text-muted">Match score</p>
            <p className="grad-text text-[22px] font-bold">92%</p>
          </FloatCard>
          <FloatCard className="bottom-6 left-4" delay={0.45}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <ShieldCheck className="size-4 text-blue" /> Evidence, not keywords
            </div>
          </FloatCard>
        </>
      )}
      {kind === 'candidate' && (
        <>
          <FloatCard className="left-0 top-8" delay={0.15}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <FileSearch className="size-4 text-violet" /> Resume auto-fill
            </div>
          </FloatCard>
          <FloatCard className="right-0 top-28" delay={0.3}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <Trophy className="size-4 text-warn" /> Shortlisted!
            </div>
          </FloatCard>
          <FloatCard className="bottom-4 left-6" delay={0.45}>
            <div className="flex gap-1.5">
              {['React', 'Node.js', 'SQL'].map((s) => (
                <span key={s} className="rounded-full bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-600">
                  {s}
                </span>
              ))}
            </div>
          </FloatCard>
        </>
      )}
      {kind === 'recruiter' && (
        <>
          <FloatCard className="left-0 top-6" delay={0.15}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <Search className="size-4 text-blue" /> 248 profiles screened
            </div>
          </FloatCard>
          <FloatCard className="right-0 top-28" delay={0.3}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <CheckCircle2 className="size-4 text-good" /> 12 eligible
            </div>
          </FloatCard>
          <FloatCard className="bottom-5 left-2" delay={0.45}>
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
              <Sparkles className="size-4 text-violet" /> Interview scheduled
            </div>
          </FloatCard>
        </>
      )}
    </div>
  );
}

function Onboarding() {
  const nav = useNav();
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const go = (n: number) => {
    if (n < 0 || n >= SLIDES.length) return;
    haptic('light');
    setDir(n > i ? 1 : -1);
    setI(n);
  };
  const finish = () => {
    markOnboarded();
    nav.replace('welcome');
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(i + 1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(i - 1);
  };
  const s = SLIDES[i]!;
  return (
    <div className="safe-top flex h-full flex-col bg-white">
      <div className="flex h-14 items-center justify-between px-5">
        <Wordmark size={20} />
        <button onClick={finish} className="tap text-[14.5px] font-semibold text-muted">
          Skip
        </button>
      </div>
      <motion.div className="relative flex min-h-0 flex-1 flex-col justify-center overflow-hidden px-6" drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={onDragEnd}>
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={i} custom={dir} initial={{ opacity: 0, x: dir * 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -60 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            <SlideArt kind={s.art} />
            <h1 className="mt-8 text-center text-[27px] font-bold leading-tight tracking-tight text-ink">{s.title}</h1>
            <p className="mx-auto mt-3 max-w-[330px] text-center text-[15px] leading-relaxed text-muted">{s.text}</p>
          </motion.div>
        </AnimatePresence>
      </motion.div>
      <div className="safe-bottom px-6 pb-4">
        <div className="mb-6 flex justify-center gap-2">
          {SLIDES.map((_, n) => (
            <motion.button key={n} aria-label={`Slide ${n + 1}`} onClick={() => go(n)} className="h-2 rounded-full" animate={{ width: n === i ? 28 : 8, backgroundColor: n === i ? '#1767f0' : '#dfe3ee' }} />
          ))}
        </div>
        <Button block size="lg" onClick={() => (i < SLIDES.length - 1 ? go(i + 1) : finish())} icon={i === SLIDES.length - 1 ? undefined : undefined}>
          {i < SLIDES.length - 1 ? 'Next' : 'Get started'} <ArrowRight className="size-5" />
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Welcome / role picker
function Welcome() {
  const nav = useNav();
  const { login } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState<Role | null>(null);
  const [saved, setSaved] = useState<SavedLogin | null>(() => {
    const e = getSavedEmail();
    return e ? { ...e, password: '' } : null;
  });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getSavedLogin().then((s) => s && setSaved(s));
    const l = takeLastDeepLink();
    if (l) openFromLink(l);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openFromLink = (l: DeepLink) => nav.push('login', { role: saved?.role || 'candidate', email: saved?.email, notice: l.reset ? 'reset' : 'verified' });
  useDeepLink(openFromLink);
  const quick = async () => {
    if (!saved) return;
    setBusy(true);
    const full = saved.password ? saved : await getSavedLogin();
    if (!full?.password) {
      setBusy(false);
      return nav.push('login', { role: saved.role, email: saved.email });
    }
    try {
      await login(full.email, full.password);
      haptic('success');
    } catch (e) {
      toast.error('Could not sign in', errMsg(e));
      nav.push('login', { role: saved.role, email: saved.email });
    } finally {
      setBusy(false);
    }
  };
  const RoleCard = ({ r, icon, title, text }: { r: Role; icon: ReactNode; title: string; text: string }) => {
    const on = role === r;
    return (
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => {
          haptic('light');
          setRole(r);
        }}
        className={cn('flex w-full items-center gap-4 rounded-[24px] border-2 p-4 text-left transition-colors', on ? 'border-blue bg-blue-50/60' : 'border-line bg-white')}
      >
        <span className={cn('flex size-14 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-7', on ? 'grad-brand text-white' : 'bg-soft text-ink')}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] font-bold text-ink">{title}</span>
          <span className="mt-0.5 block text-[13.5px] leading-snug text-muted">{text}</span>
        </span>
        <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-blue bg-blue' : 'border-line')}>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="size-2.5 rounded-full bg-white" />}</span>
      </motion.button>
    );
  };
  return (
    <div className="safe-top flex h-full flex-col bg-white">
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6">
        <div className="absolute -top-24 left-1/2 size-[420px] -translate-x-1/2 rounded-full bg-gradient-to-br from-blue-50 to-violet-50 blur-2xl" />
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 15 }} className="relative overflow-hidden rounded-[26px] shadow-[0_20px_45px_-15px_rgba(23,103,240,.55)]">
          <AppMark size={84} animate />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="relative mt-6">
          <Wordmark size={30} tagline />
        </motion.div>
      </div>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, type: 'spring', stiffness: 200, damping: 22 }} className="safe-bottom px-5 pb-3">
        {saved && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
            <button onClick={quick} disabled={busy} className="tap flex w-full items-center gap-3 rounded-[22px] bg-navy p-3.5 text-left text-white shadow-[var(--shadow-float)]">
              <Avatar name={saved.email} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] text-white/70">Continue as {saved.role}</span>
                <span className="block truncate text-[15px] font-bold">{saved.email}</span>
              </span>
              <span className="grad-brand flex h-10 items-center rounded-full px-4 text-[14px] font-bold">{busy ? '…' : 'Log in'}</span>
            </button>
            <div className="my-4 flex items-center gap-3 text-[12px] font-medium text-faint">
              <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
            </div>
          </motion.div>
        )}
        <p className="mb-3 text-center text-[15px] font-semibold text-ink">How will you use Hiremind?</p>
        <div className="space-y-3">
          <RoleCard r="candidate" icon={<GraduationCap />} title="I'm looking for a job" text="Students & job seekers — get matched on proof" />
          <RoleCard r="recruiter" icon={<Briefcase />} title="I'm hiring" text="Recruiters & companies — shortlist with evidence" />
        </div>
        <Button block size="lg" className="mt-5" disabled={!role} onClick={() => nav.push('signup', { role })}>
          Create account <ArrowRight className="size-5" />
        </Button>
        <button onClick={() => nav.push('login', { role: role || 'candidate' })} className="tap mt-3 w-full py-2 text-center text-[14.5px] font-medium text-muted">
          Already have an account? <span className="font-bold text-blue">Log in</span>
        </button>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------- Login
function Login({ params }: { params: Params }) {
  const nav = useNav();
  const { login, resendConfirmation } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState<Role>(params.role || 'candidate');
  const [email, setEmail] = useState<string>(params.email || getSavedEmail()?.email || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);
  const [hasSaved, setHasSaved] = useState(() => !!getSavedEmail());
  useEffect(() => {
    getSavedLogin().then((s) => {
      if (!s) return;
      setHasSaved(true);
      if (!params.email || params.email === s.email) {
        setEmail(s.email);
        if (s.password) setPassword(s.password);
        if (!params.role) setRole(s.role);
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setError('');
    setUnconfirmed(false);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address');
    if (!password) return setError('Enter your password');
    setBusy(true);
    try {
      const u = await login(email, password);
      if (remember) {
        const saved = await saveLogin({ email: email.trim().toLowerCase(), password, role: u.role });
        if (saved === 'full') toast.success('Login saved on this phone ✓', 'Next time just tap “Continue”.');
        else if (isNative) toast.info('Only your email was saved', 'This phone did not allow saving the password securely.');
      } else await forgetLogin();
      haptic('success');
      if (u.role !== role) toast.info(`Signed in as ${u.role === 'recruiter' ? 'a recruiter' : 'a candidate'}`, 'This account is registered with that role.');
    } catch (e) {
      setError(errMsg(e));
      if (e instanceof ApiError && e.fields?.code === 'unconfirmed') setUnconfirmed(true);
      haptic('warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="" back footer={<p className="pb-1 text-center text-[14px] text-muted">New to Hiremind? <button onClick={() => nav.replace('signup', { role })} className="font-bold text-blue">Create account</button></p>}>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <div className="mb-6 mt-2">
          <div className="mb-5 inline-flex overflow-hidden rounded-2xl shadow-[0_12px_30px_-12px_rgba(23,103,240,.5)]">
            <AppMark size={52} />
          </div>
          {params.notice && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 flex items-center gap-2 rounded-2xl bg-good-50 px-4 py-3 text-[14px] font-semibold text-good">
              <CheckCircle2 className="size-5" /> {params.notice === 'reset' ? 'Password changed — log in with your new password.' : 'Email verified — you can log in now.'}
            </motion.div>
          )}
          <h1 className="text-[30px] font-bold leading-tight tracking-tight text-ink">Welcome back</h1>
          <p className="mt-1.5 text-[15px] text-muted">Log in to continue to your {role === 'recruiter' ? 'recruiter' : 'candidate'} dashboard.</p>
        </div>
        <Segmented
          className="mb-6"
          value={role}
          onChange={setRole}
          options={[
            { value: 'candidate', label: 'Candidate' },
            { value: 'recruiter', label: 'Recruiter' },
          ]}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input label="Email" name="email" type="email" inputMode="email" autoComplete="username email" autoCapitalize="none" icon={<Mail />} placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Password" name="password" type="password" autoComplete="current-password" icon={<Lock />} placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="-mt-1 mb-5 flex items-center justify-between">
            <button type="button" role="checkbox" aria-checked={remember} onClick={() => { haptic('light'); setRemember((r) => !r); }} className="flex items-center gap-2 text-[14px] font-medium text-body">
              <span className={cn('flex size-5 items-center justify-center rounded-md border-2 transition-colors', remember ? 'border-blue bg-blue text-white' : 'border-line')}>
                {remember && <CheckCircle2 className="size-3.5" strokeWidth={3} />}
              </span>
              Remember me
            </button>
            <button type="button" onClick={() => nav.push('forgot', { email })} className="text-[14px] font-semibold text-blue">
              Forgot password?
            </button>
          </div>
          {hasSaved && (
            <button
              type="button"
              onClick={async () => {
                await forgetLogin();
                setHasSaved(false);
                setEmail('');
                setPassword('');
                toast.info('Saved login removed from this phone');
              }}
              className="-mt-2 mb-4 text-[13px] font-medium text-faint underline"
            >
              Use a different account
            </button>
          )}
          <AnimatePresence>
            {error && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mb-4 overflow-hidden">
                <div className="rounded-2xl bg-bad-50 px-4 py-3 text-[14px] font-medium text-bad">
                  {error}
                  {unconfirmed && (
                    <button
                      type="button"
                      className="mt-1.5 block font-bold underline"
                      onClick={() =>
                        resendConfirmation(email)
                          .then(() => toast.success('Confirmation email sent', 'Check your inbox.'))
                          .catch((e) => toast.error('Could not send', errMsg(e)))
                      }
                    >
                      Resend confirmation email
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <Button type="submit" block size="lg" loading={busy}>
            Log in
          </Button>
        </form>
      </motion.div>
    </Screen>
  );
}

// ---------------------------------------------------------------- Sign up
function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

function Signup({ params }: { params: Params }) {
  const nav = useNav();
  const { register } = useAuth();
  const [role, setRole] = useState<Role>(params.role || 'candidate');
  const [f, setF] = useState({ fullName: '', email: '', password: '', company: '', designation: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const st = strength(f.password);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (f.fullName.trim().length < 2) e.fullName = 'Enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
    if (f.password.length < 8) e.password = 'Use at least 8 characters';
    if (role === 'recruiter' && f.company.trim().length < 2) e.company = 'Enter your company name';
    setErrors(e);
    if (Object.keys(e).length) return haptic('warning');
    setBusy(true);
    try {
      const r = await register({ ...f, role });
      if (r.needsConfirmation) nav.replace('checkEmail', { email: f.email.trim().toLowerCase(), role });
      else haptic('success');
    } catch (err) {
      setErrors({ form: errMsg(err) });
      haptic('warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="" back footer={<p className="pb-1 text-center text-[14px] text-muted">Already registered? <button onClick={() => nav.replace('login', { role, email: f.email })} className="font-bold text-blue">Log in</button></p>}>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="mt-2 text-[30px] font-bold leading-tight tracking-tight text-ink">Create your account</h1>
        <p className="mb-6 mt-1.5 text-[15px] text-muted">{role === 'recruiter' ? 'Find candidates whose work proves their skills.' : 'Get matched on what you have actually built.'}</p>
        <Segmented
          className="mb-6"
          value={role}
          onChange={setRole}
          options={[
            { value: 'candidate', label: 'Candidate' },
            { value: 'recruiter', label: 'Recruiter' },
          ]}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Input label="Full name" autoComplete="name" icon={<UserIcon />} placeholder="e.g. Sanket Gaikwad" value={f.fullName} onChange={set('fullName')} error={errors.fullName} />
          <Input label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" icon={<Mail />} placeholder="you@example.com" value={f.email} onChange={set('email')} error={errors.email} />
          <AnimatePresence initial={false}>
            {role === 'recruiter' && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <Input label="Company" icon={<Building2 />} placeholder="Company name" value={f.company} onChange={set('company')} error={errors.company} />
                <Input label="Your designation" icon={<BadgeCheck />} placeholder="e.g. HR Manager" value={f.designation} onChange={set('designation')} />
              </motion.div>
            )}
          </AnimatePresence>
          <Input label="Password" type="password" autoComplete="new-password" icon={<Lock />} placeholder="At least 8 characters" value={f.password} onChange={set('password')} error={errors.password} />
          {f.password && (
            <div className="-mt-2 mb-5">
              <div className="flex gap-1.5">
                {[0, 1, 2, 3].map((n) => (
                  <motion.span key={n} className="h-1.5 flex-1 rounded-full" animate={{ backgroundColor: n < st ? (st <= 1 ? '#c9344f' : st === 2 ? '#b7780a' : '#12866f') : '#e9ebf3' }} />
                ))}
              </div>
              <p className="mt-1.5 text-[12.5px] text-muted">{['Too weak', 'Weak', 'Okay', 'Strong', 'Very strong'][st]}</p>
            </div>
          )}
          {errors.form && <div className="mb-4 rounded-2xl bg-bad-50 px-4 py-3 text-[14px] font-medium text-bad">{errors.form}</div>}
          <Button type="submit" block size="lg" loading={busy}>
            Create account
          </Button>
          <p className="mt-4 text-center text-[12.5px] leading-relaxed text-faint">By continuing you agree to the Terms and Privacy Policy. Gender, age and contact details are never used for matching.</p>
        </form>
      </motion.div>
    </Screen>
  );
}

// ---------------------------------------------------------------- Forgot password
function Forgot({ params }: { params: Params }) {
  const { requestPasswordReset } = useAuth();
  const nav = useNav();
  const [email, setEmail] = useState(params.email || '');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useDeepLink((l) => nav.replace('login', { email, notice: l.reset ? 'reset' : 'verified' }));
  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address');
    setBusy(true);
    setError('');
    try {
      await requestPasswordReset(email);
      setSent(true);
      haptic('success');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title="" back>
      <AnimatePresence mode="wait">
        {sent ? (
          <motion.div key="sent" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="pt-10 text-center">
            <div className="floaty mx-auto mb-6 flex size-24 items-center justify-center rounded-[32px] bg-good-50 text-good">
              <MailCheck className="size-11" />
            </div>
            <h1 className="text-[24px] font-bold text-ink">Check your inbox</h1>
            <p className="mx-auto mt-2 max-w-[300px] text-[15px] leading-relaxed text-muted">We sent a reset link to <b className="text-ink">{email}</b>. Open it, set a new password, then log in here.</p>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mb-5 mt-2 flex size-14 items-center justify-center rounded-2xl bg-blue-50 text-blue">
              <Lock className="size-7" />
            </div>
            <h1 className="text-[28px] font-bold tracking-tight text-ink">Forgot password?</h1>
            <p className="mb-6 mt-1.5 text-[15px] text-muted">Enter your email and we'll send you a link to reset it.</p>
            <Input label="Email" type="email" inputMode="email" autoCapitalize="none" icon={<Mail />} value={email} onChange={(e) => setEmail(e.target.value)} error={error} placeholder="you@example.com" />
            <Button block size="lg" loading={busy} onClick={submit}>
              Send reset link
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Screen>
  );
}

// ---------------------------------------------------------------- Check email
function CheckEmail({ params }: { params: Params }) {
  const nav = useNav();
  const { resendConfirmation } = useAuth();
  const toast = useToast();
  useDeepLink((l) => nav.replace('login', { role: params.role, email: params.email, notice: l.reset ? 'reset' : 'verified' }));
  const [cool, setCool] = useState(60);
  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);
  return (
    <Screen title="" back>
      <div className="flex flex-col items-center pt-8 text-center">
        <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }} className="relative mb-7">
          <div className="grad-brand flex size-28 items-center justify-center rounded-[36px] text-white shadow-[var(--shadow-float)]">
            <Mail className="size-12" />
          </div>
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4, type: 'spring' }} className="absolute -right-2 -top-2 flex size-9 items-center justify-center rounded-full bg-good text-white ring-4 ring-white">
            <CheckCircle2 className="size-5" />
          </motion.span>
        </motion.div>
        <h1 className="text-[26px] font-bold tracking-tight text-ink">Verify your email</h1>
        <p className="mt-2 max-w-[310px] text-[15px] leading-relaxed text-muted">
          We sent a confirmation link to <b className="text-ink">{params.email}</b>. Open it on this phone or any device, then come back and log in.
        </p>
        <div className="mt-8 w-full space-y-3">
          <Button block size="lg" onClick={() => nav.replace('login', { role: params.role, email: params.email })}>
            I've verified — Log in
          </Button>
          <Button
            block
            variant="outline"
            disabled={cool > 0}
            onClick={() =>
              resendConfirmation(params.email)
                .then(() => {
                  toast.success('Email sent again');
                  setCool(60);
                })
                .catch((e) => toast.error('Could not send', errMsg(e)))
            }
          >
            {cool > 0 ? `Resend in ${cool}s` : 'Resend email'}
          </Button>
        </div>
        <p className="mt-6 text-[13px] text-faint">Can't find it? Check your spam or promotions folder.</p>
      </div>
    </Screen>
  );
}

export const authScreens = { onboarding: Onboarding, welcome: Welcome, login: Login, signup: Signup, forgot: Forgot, checkEmail: CheckEmail };
