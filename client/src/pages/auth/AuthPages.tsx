import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, User, Building2, Briefcase, CheckCircle2, XCircle, ArrowLeft, Eye, EyeOff, GraduationCap, Search } from 'lucide-react';
import { Logo } from '../../components/layout/PublicLayout';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { Spinner } from '../../components/ui/Feedback';
import { useToast } from '../../components/ui/Overlay';
import { DotField, TiltCard } from '../../components/fx';
import { useAuth, homeFor } from '../../lib/auth';
import { ApiError } from '../../lib/api';
import { useDocumentTitle } from '../../lib/hooks';
import { cn } from '../../lib/utils';
import type { Role } from '../../lib/types';

function ServerStatus() {
  const { configError } = useAuth();
  if (!configError) return null;
  return (
    <div role="alert" className="mb-6 rounded-xl border border-[#f3d3d8] bg-miss-50 px-4 py-3 text-[13.5px] text-miss-600">
      <p className="font-semibold">The server isn’t ready</p>
      <p className="mt-0.5">{configError}</p>
      <p className="mt-1 text-[12.5px] opacity-80">Retrying automatically…</p>
    </div>
  );
}

function AuthShell({ title, subtitle, children, aside }: { title: string; subtitle?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <Link to="/" className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
            <ArrowLeft className="size-3.5" /> Back to site
          </Link>
        </div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[30px] font-semibold leading-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-[15px] text-muted">{subtitle}</p>}
          <div className="mt-8">
            <ServerStatus />
            {children}
          </div>
        </motion.div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute inset-0 opacity-50">
          <DotField gap={24} />
        </div>
        <div className="relative flex h-full flex-col justify-center p-14">{aside || <DefaultAside />}</div>
      </div>
    </div>
  );
}

function DefaultAside() {
  return (
    <TiltCard max={6} className="max-w-md">
      <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-7 text-white backdrop-blur">
        <p className="font-display text-[26px] font-semibold leading-snug text-white">A skill you forgot to list can still count — if one of your projects shows you used it.</p>
        <p className="mt-5 text-[14px] text-white/60">Hiremind reads project and internship descriptions for evidence and labels anything it infers as AI-inferred, so recruiters know what you claimed and what you demonstrated.</p>
      </div>
    </TiltCard>
  );
}

function PasswordInput(props: { label: string; value: string; onChange: (v: string) => void; error?: string; autoComplete?: string; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input label={props.label} type={show ? 'text' : 'password'} icon={<Lock />} value={props.value} onChange={(e) => props.onChange(e.target.value)} error={props.error} autoComplete={props.autoComplete} hint={props.hint} required className="pr-10" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2.5 top-[34px] rounded p-1 text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

const passwordProblem = (p: string) => (p.length < 8 ? 'Use at least 8 characters' : !/[A-Za-z]/.test(p) || !/[0-9]/.test(p) ? 'Include at least one letter and one number' : '');

export function Login() {
  useDocumentTitle('Log in');
  const { login, user, resendConfirmation } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const recruiterHint = params.get('role') === 'recruiter';
  if (user) return <Navigate to={params.get('next') || homeFor(user.role)} replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) errs.email = 'Enter a valid email';
    if (!password) errs.password = 'Enter your password';
    setErrors(errs);
    setUnconfirmed(false);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const u = await login(email, password);
      const next = params.get('next');
      nav(next && next.startsWith(`/${u.role}`) ? next : homeFor(u.role), { replace: true });
    } catch (err) {
      const e2 = err as ApiError;
      setUnconfirmed(e2.fields?.code === 'unconfirmed');
      setErrors({ form: e2.message });
    } finally {
      setBusy(false);
    }
  };
  const resend = async () => {
    try {
      await resendConfirmation(email);
      toast.success('Confirmation email sent', `Check ${email} and click the link.`);
    } catch (e) {
      toast.error('Could not resend', (e as ApiError).message);
    }
  };
  return (
    <AuthShell title={recruiterHint ? 'Recruiter login' : 'Welcome back'} subtitle="Log in to your candidate or recruiter account. You’ll be taken to the right dashboard automatically.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && (
          <div role="alert" className="rounded-xl bg-miss-50 px-3.5 py-2.5 text-[13.5px] text-miss-600">
            {errors.form}
            {unconfirmed && (
              <button type="button" onClick={resend} className="ml-1 font-medium underline">
                Resend confirmation email
              </button>
            )}
          </div>
        )}
        <Input label="Email" type="email" icon={<Mail />} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} required />
        <PasswordInput label="Password" value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-[13px] font-medium text-brand-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Log in
        </Button>
      </form>
      <p className="mt-6 text-center text-[14px] text-muted">
        New to Hiremind?{' '}
        <Link to="/register" className="font-medium text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterChoice() {
  useDocumentTitle('Create an account');
  const { user } = useAuth();
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  const opt = (role: Role, icon: ReactNode, title: string, text: string) => (
    <Link to={`/register/${role}`} className="group flex gap-4 rounded-2xl border border-line bg-white p-5 transition-[border,box-shadow] hover:border-brand-300 hover:shadow-[var(--shadow-card)]">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 [&_svg]:size-5">{icon}</span>
      <div>
        <p className="font-semibold text-ink group-hover:text-brand-800">{title}</p>
        <p className="text-[14px] text-muted">{text}</p>
      </div>
    </Link>
  );
  return (
    <AuthShell title="Create your account" subtitle="Choose the account type that fits you. You can’t switch roles later, so pick carefully.">
      <div className="space-y-3">
        {opt('candidate', <GraduationCap />, 'I’m a candidate', 'Build an evidence-rich profile and get discovered by recruiters.')}
        {opt('recruiter', <Search />, 'I’m a recruiter', 'Upload job descriptions and get AI shortlists backed by evidence.')}
      </div>
      <p className="mt-6 text-center text-[14px] text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}

export function Register() {
  const { role: roleParam } = useParams();
  const role: Role = roleParam === 'recruiter' ? 'recruiter' : 'candidate';
  useDocumentTitle(role === 'recruiter' ? 'Recruiter registration' : 'Candidate registration');
  const { register, user, resendConfirmation } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ fullName: '', email: '', password: '', confirm: '', company: '', designation: '' });
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (user && !busy) return <Navigate to={homeFor(user.role)} replace />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (f.fullName.trim().length < 2) errs.fullName = 'Please enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) errs.email = 'Enter a valid email';
    const pw = passwordProblem(f.password);
    if (pw) errs.password = pw;
    if (f.confirm !== f.password) errs.confirm = 'Passwords do not match';
    if (role === 'recruiter' && f.company.trim().length < 2) errs.company = 'Company name is required';
    if (!agree) errs.agree = 'Please accept the terms to continue';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await register({ fullName: f.fullName, email: f.email, password: f.password, role, company: role === 'recruiter' ? f.company : undefined, designation: f.designation || undefined });
      if (res.needsConfirmation) {
        setSentTo(f.email.trim().toLowerCase());
        setBusy(false);
        return;
      }
      toast.success('Account created');
      nav(role === 'recruiter' ? '/recruiter' : '/candidate/profile', { replace: true });
    } catch (err) {
      const e2 = err as ApiError;
      setErrors({ form: e2.message });
      setBusy(false);
    }
  };
  if (sentTo)
    return (
      <AuthShell title="Confirm your email" subtitle="One last step before you can log in.">
        <div className="rounded-2xl border border-line bg-mist/60 p-6">
          <Mail className="size-7 text-brand-600" />
          <p className="mt-3 text-[16px] font-semibold text-ink">We sent a confirmation link to {sentTo}</p>
          <p className="mt-1 text-[14px] text-muted">Open the email from Supabase Auth and click the link. You’ll be signed in and taken to your {role} dashboard. Check spam if you don’t see it.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={async () => {
                try {
                  await resendConfirmation(sentTo);
                  toast.success('Confirmation email sent again');
                } catch (e) {
                  toast.error('Could not resend', (e as ApiError).message);
                }
              }}
            >
              Resend email
            </Button>
            <Button to="/login">Go to log in</Button>
          </div>
        </div>
      </AuthShell>
    );
  return (
    <AuthShell
      title={role === 'recruiter' ? 'Create a recruiter account' : 'Create your candidate profile'}
      subtitle={
        <>
          Registering as a <b className="text-ink">{role}</b>.{' '}
          <Link to={`/register/${role === 'recruiter' ? 'candidate' : 'recruiter'}`} className="font-medium text-brand-700 hover:underline">
            Register as a {role === 'recruiter' ? 'candidate' : 'recruiter'} instead
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-xl bg-miss-50 px-3.5 py-2.5 text-[13.5px] text-miss-600">
            {errors.form}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-mist p-1" role="radiogroup" aria-label="Account type">
          {(['candidate', 'recruiter'] as Role[]).map((r) => (
            <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => nav(`/register/${r}`, { replace: true })} className={cn('rounded-lg py-2 text-[14px] font-medium capitalize transition-colors', role === r ? 'bg-white text-ink shadow-[var(--shadow-card)]' : 'text-muted hover:text-ink')}>
              {r}
            </button>
          ))}
        </div>
        <Input label="Full name" icon={<User />} autoComplete="name" value={f.fullName} onChange={set('fullName')} error={errors.fullName} required />
        <Input label={role === 'recruiter' ? 'Work email' : 'Email'} type="email" icon={<Mail />} autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} required />
        {role === 'recruiter' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Company" icon={<Building2 />} value={f.company} onChange={set('company')} error={errors.company} required />
            <Input label="Designation" icon={<Briefcase />} value={f.designation} onChange={set('designation')} />
          </div>
        )}
        <PasswordInput label="Password" value={f.password} onChange={(v) => setF({ ...f, password: v })} error={errors.password} autoComplete="new-password" hint="At least 8 characters with a letter and a number" />
        <PasswordInput label="Confirm password" value={f.confirm} onChange={(v) => setF({ ...f, confirm: v })} error={errors.confirm} autoComplete="new-password" />
        <label className="flex items-start gap-2.5 text-[13.5px] text-body">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 rounded accent-[var(--color-brand-600)]" />
          <span>
            I agree to the{' '}
            <Link to="/terms" className="text-brand-700 underline">
              terms
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-brand-700 underline">
              privacy policy
            </Link>
            .
          </span>
        </label>
        {errors.agree && <p className="-mt-2 text-[12.5px] text-miss-600">{errors.agree}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  useDocumentTitle('Forgot password');
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email');
    setBusy(true);
    setError('');
    try {
      await requestPasswordReset(email);
      setDone(true);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Reset your password" subtitle="Enter the email you registered with and we’ll send you a reset link.">
      {done ? (
        <div className="rounded-2xl border border-line bg-mist/60 p-5">
          <CheckCircle2 className="size-6 text-brand-600" />
          <p className="mt-3 font-medium text-ink">Check your inbox</p>
          <p className="mt-1 text-[14px] text-muted">If an account exists for {email}, Supabase has sent a password reset link. Open it on this or any device.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <Input label="Email" type="email" icon={<Mail />} value={email} onChange={(e) => setEmail(e.target.value)} error={error} required />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-[14px]">
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Back to log in
        </Link>
      </p>
    </AuthShell>
  );
}

/** Supabase redirects here from the reset email with a recovery session in the URL. */
export function ResetPassword() {
  useDocumentTitle('Choose a new password');
  const { supabase, updatePassword, recovery, loading } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [doneForApp, setDoneForApp] = useState(false);
  const urlError = new URLSearchParams(window.location.hash.slice(1)).get('error_description') || new URLSearchParams(window.location.search).get('error_description');
  useEffect(() => {
    if (!supabase) return;
    const check = () => supabase.auth.getSession().then(({ data }) => setHasSession(!!data.session));
    check();
    const t = setTimeout(check, 1200);
    return () => clearTimeout(t);
  }, [supabase, recovery]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const p = passwordProblem(pw);
    if (p) errs.password = p;
    if (pw !== confirm) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await updatePassword(pw);
      if (fromApp()) {
        setDoneForApp(true);
        return;
      }
      toast.success('Password updated', 'You are signed in with your new password.');
      nav('/dashboard', { replace: true });
    } catch (err) {
      setErrors({ form: (err as ApiError).message });
    } finally {
      setBusy(false);
    }
  };
  if (doneForApp)
    return (
      <AuthShell title="Password changed">
        <div className="rounded-2xl border border-line bg-mist/60 p-6">
          <OpenAppCard title="Your password is changed" text="Go back to the Hiremind AI app and log in with your new password." path="login?reset=1" />
        </div>
      </AuthShell>
    );
  if (loading || hasSession === null)
    return (
      <AuthShell title="Choose a new password">
        <div className="flex items-center gap-3 text-muted">
          <Spinner /> Checking your reset link…
        </div>
      </AuthShell>
    );
  if (!hasSession)
    return (
      <AuthShell title="Reset link invalid or expired" subtitle={urlError || 'Open the latest reset email, or request a new link.'}>
        <Button to="/forgot-password">Request a new link</Button>
      </AuthShell>
    );
  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-xl bg-miss-50 px-3.5 py-2.5 text-[13.5px] text-miss-600">
            {errors.form}
          </p>
        )}
        <PasswordInput label="New password" value={pw} onChange={setPw} error={errors.password} autoComplete="new-password" hint="At least 8 characters with a letter and a number" />
        <PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} error={errors.confirm} autoComplete="new-password" />
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}

/** Supabase redirects here after the user clicks the sign-up confirmation link. */
// ---------- Back to the mobile app (links sent from the Hiremind AI app carry ?app=1) ----------
const fromApp = () => new URLSearchParams(window.location.search).get('app') === '1';
function openApp(path: string) {
  const android = /android/i.test(navigator.userAgent);
  window.location.href = android ? `intent://${path}#Intent;scheme=hiremind;package=com.hiremind.ai;end` : `hiremind://${path}`;
}
function OpenAppCard({ title, text, path }: { title: string; text: string; path: string }) {
  useEffect(() => {
    const t = setTimeout(() => openApp(path), 900);
    return () => clearTimeout(t);
  }, [path]);
  return (
    <>
      <CheckCircle2 className="size-7 text-brand-600" />
      <p className="mt-3 text-[17px] font-semibold text-ink">{title}</p>
      <p className="mt-1 text-[14px] text-muted">{text}</p>
      <Button className="mt-5 w-full" size="lg" onClick={() => openApp(path)}>
        Open Hiremind AI app
      </Button>
      <p className="mt-3 text-[12.5px] text-muted">Not on your phone? You can also log in on this website.</p>
    </>
  );
}

export function VerifyEmail() {
  useDocumentTitle('Verify email');
  const { user, loading, refresh } = useAuth();
  const [waited, setWaited] = useState(false);
  const urlError = new URLSearchParams(window.location.hash.slice(1)).get('error_description') || new URLSearchParams(window.location.search).get('error_description');
  useEffect(() => {
    const t = setTimeout(() => {
      refresh();
      setWaited(true);
    }, 1500);
    return () => clearTimeout(t);
  }, [refresh]);
  return (
    <AuthShell title="Email verification">
      <div className="rounded-2xl border border-line bg-mist/60 p-6">
        {urlError ? (
          <>
            <XCircle className="size-7 text-miss-600" />
            <p className="mt-3 text-[17px] font-semibold text-ink">We couldn’t verify this link</p>
            <p className="mt-1 text-[14px] text-muted">{urlError}. Log in to request a new confirmation email.</p>
            <Button className="mt-5" variant="secondary" to="/login">
              Log in
            </Button>
          </>
        ) : fromApp() && (user || (waited && !loading)) ? (
          <OpenAppCard title="Your email is verified" text="Go back to the Hiremind AI app and log in with your email and password." path="login?verified=1" />
        ) : user ? (
          <>
            <CheckCircle2 className="size-7 text-brand-600" />
            <p className="mt-3 text-[17px] font-semibold text-ink">Your email is verified</p>
            <Button className="mt-5" to={homeFor(user.role)}>
              Go to dashboard
            </Button>
          </>
        ) : loading || !waited ? (
          <div className="flex items-center gap-3">
            <Spinner /> Verifying your email…
          </div>
        ) : (
          <>
            <CheckCircle2 className="size-7 text-brand-600" />
            <p className="mt-3 text-[17px] font-semibold text-ink">Email confirmed</p>
            <p className="mt-1 text-[14px] text-muted">Log in with your email and password to continue.</p>
            <Button className="mt-5" to="/login">
              Log in
            </Button>
          </>
        )}
      </div>
    </AuthShell>
  );
}

/** /dashboard → role-based redirect */
export function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
}
