import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, User, GraduationCap, FolderGit2, Briefcase, Award, Wrench, Link2, FileText, SlidersHorizontal, ShieldCheck, Calendar, Settings, Github, Linkedin, Globe, Plus, Trash2, Wand2, UploadCloud, CheckCircle2, AlertTriangle, MapPin, BadgeCheck, Star, Loader2, X } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, useMeta } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { emitRefresh, useNav, useRefreshOn } from '../../lib/nav';
import { cn, fmtDate } from '../../lib/utils';
import { openUrl } from '../../lib/env';
import type { LinkCheck } from '../../lib/types';
import { Avatar, Badge, Button, Card, ErrorBox, Group, ListRow, Reveal, Ring, Skeleton } from '../../ui/core';
import { Chips, FilePick, Input, Select, TagInput, Textarea, Toggle } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useConfirm, useToast } from '../../ui/Sheet';
import type { CandOverview } from './Home';

export interface ProfileData {
  profile: {
    fullName: string; email: string; emailVerified: boolean; phone: string; gender: string; dateOfBirth: string; city: string; state: string; country: string; preferredLocation: string; summary: string; employmentStatus: string; headline: string; avatarPath: string | null;
    githubUrl: string; linkedinUrl: string; portfolioUrl: string; otherLinks: { label: string; url: string }[]; resumeName: string | null; resumeReadable: boolean; visibility: 'visible' | 'hidden'; notifyOnDiscovery: boolean;
  };
  preferences: { preferredStates: string[]; preferredCities: string[]; workModes: string[]; jobTypes: string[]; openToRelocate: boolean };
}

const IMG = 'image/png,image/jpeg,image/webp';
const DOC = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function useAvatarUpload(onDone: () => void) {
  const toast = useToast();
  const { refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const upload = async (f: File) => {
    if (f.size > 3 * 1024 * 1024) return toast.error('Photo too large', 'Choose an image under 3 MB.');
    setBusy(true);
    try {
      await api.upload('/candidate/avatar', f);
      toast.success('Photo updated');
      await refresh();
      onDone();
    } catch (e) {
      toast.error('Upload failed', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, upload };
}

export function ProfileTab() {
  const nav = useNav();
  const prof = useApi<ProfileData>('/candidate/profile');
  const ov = useApi<CandOverview>('/candidate/overview');
  const reload = () => Promise.all([prof.reload(), ov.reload()]);
  useRefreshOn('profile', reload);
  const av = useAvatarUpload(reload);
  const p = prof.data?.profile;
  const c = ov.data?.counts;
  const pct = ov.data?.completion.percent ?? 0;

  return (
    <Screen title="Profile" tabbar back={false} onRefresh={reload} right={<button onClick={() => nav.push('account')} className="tap mr-1 flex size-10 items-center justify-center" aria-label="Settings"><Settings className="size-[22px] text-ink" /></button>}>
      {prof.error && <ErrorBox message={prof.error} onRetry={reload} />}
      {!p ? (
        <Skeleton className="mt-2 h-56 rounded-[28px]" />
      ) : (
        <Reveal>
          <div className="relative mt-2 overflow-hidden rounded-[28px] bg-gradient-to-br from-blue-50 via-white to-violet-50 p-5 text-center ring-1 ring-line/70">
            <div className="relative mx-auto w-fit">
              <Ring value={pct} size={112} stroke={5} id="prof">
                <Avatar name={p.fullName} path={p.avatarPath} size={92} />
              </Ring>
              <FilePick accept={IMG} onPick={av.upload} className="absolute bottom-1 right-1">
                <span className="grad-brand flex size-9 items-center justify-center rounded-full text-white ring-4 ring-white">{av.busy ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}</span>
              </FilePick>
            </div>
            <h1 className="mt-3 text-[22px] font-bold tracking-tight text-ink">{p.fullName}</h1>
            {p.headline && <p className="mt-0.5 text-[14px] text-body">{p.headline}</p>}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {(p.city || p.state) && <Badge icon={<MapPin />}>{[p.city, p.state].filter(Boolean).join(', ')}</Badge>}
              <Badge tone={pct >= 80 ? 'good' : 'warn'} icon={<Star />}>{pct}% complete</Badge>
              {p.visibility === 'hidden' && <Badge tone="gray">Hidden</Badge>}
            </div>
            <Button size="sm" variant="outline" className="mt-4" icon={<User />} onClick={() => nav.push('profileEdit')}>
              Edit details
            </Button>
          </div>
        </Reveal>
      )}

      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Your evidence</p>
      <Reveal>
        <Group>
          <ListRow icon={<GraduationCap />} title="Education" sub={c ? `${c.education} added` : ' '} onClick={() => nav.push('collection', { name: 'education' })} />
          <ListRow icon={<FolderGit2 />} title="Projects" sub={c ? `${c.projects} added` : ' '} onClick={() => nav.push('collection', { name: 'projects' })} />
          <ListRow icon={<Briefcase />} tone="violet" title="Internships & experience" sub={c ? `${c.internships} added` : ' '} onClick={() => nav.push('collection', { name: 'internships' })} />
          <ListRow icon={<Award />} tone="warn" title="Certifications" sub={c ? `${c.certifications} added` : ' '} onClick={() => nav.push('collection', { name: 'certifications' })} />
          <ListRow icon={<Wrench />} tone="good" title="Skills" sub={c ? `${c.skills} added` : ' '} onClick={() => nav.push('skills')} />
        </Group>
      </Reveal>

      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Resume & links</p>
      <Reveal>
        <Group>
          <ListRow icon={<FileText />} title="Resume" sub={p?.resumeName || 'Not uploaded'} onClick={() => nav.push('resume')} />
          <ListRow icon={<Wand2 />} tone="violet" title="Auto-fill from resume" sub="Projects & internships, word for word" onClick={() => nav.push(p?.resumeReadable ? 'autofill' : 'resume')} />
          <ListRow icon={<Link2 />} title="GitHub & links" sub={p?.githubUrl ? 'GitHub added' : 'Add GitHub, LinkedIn, portfolio'} onClick={() => nav.push('links')} />
        </Group>
      </Reveal>

      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Preferences</p>
      <Reveal>
        <Group>
          <ListRow icon={<SlidersHorizontal />} title="Job preferences" sub="Locations, work mode, job type" onClick={() => nav.push('preferences')} />
          <ListRow icon={<ShieldCheck />} tone="good" title="Privacy & visibility" sub={p?.visibility === 'hidden' ? 'Hidden from recruiters' : 'Visible to recruiters'} onClick={() => nav.push('privacy')} />
          <ListRow icon={<Calendar />} tone="violet" title="Interviews" onClick={() => nav.push('interviews')} />
          <ListRow icon={<Settings />} tone="gray" title="Account & security" onClick={() => nav.push('account')} />
        </Group>
      </Reveal>
    </Screen>
  );
}

// ---------------------------------------------------------------- Edit personal details
const EMPLOYMENT = ['Student', 'Fresher — looking for a job', 'Working — open to opportunities', 'Working — not looking', 'Freelancer'];

export function ProfileEdit() {
  const nav = useNav();
  const toast = useToast();
  const meta = useMeta();
  const { refresh } = useAuth();
  const { data, loading, error, reload } = useApi<ProfileData>('/candidate/profile');
  const [f, setF] = useState<ProfileData['profile'] | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const av = useAvatarUpload(reload);
  const confirm = useConfirm();
  useEffect(() => {
    if (data && !f) setF(data.profile);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof ProfileData['profile']) => (e: { target: { value: string } }) => setF((s) => (s ? { ...s, [k]: e.target.value } : s));
  const setV = (k: keyof ProfileData['profile'], v: string) => setF((s) => (s ? { ...s, [k]: v } : s));

  const save = async () => {
    if (!f) return;
    const e: Record<string, string> = {};
    if (f.fullName.trim().length < 2) e.fullName = 'Full name is required';
    if (!f.city.trim()) e.city = 'City is required';
    if (!f.state.trim()) e.state = 'State is required';
    if (f.phone && !/^\+?[0-9 -]{7,15}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number';
    setErrors(e);
    if (Object.keys(e).length) return toast.error('Check the highlighted fields');
    setSaving(true);
    try {
      await api.put('/candidate/profile', { fullName: f.fullName, headline: f.headline, phone: f.phone, gender: f.gender, dateOfBirth: f.dateOfBirth, city: f.city, state: f.state, country: f.country || 'India', preferredLocation: f.preferredLocation, summary: f.summary, employmentStatus: f.employmentStatus });
      toast.success('Profile saved');
      await refresh();
      emitRefresh('profile');
      nav.pop();
    } catch (err) {
      const x = err as { fields?: Record<string, string> };
      setErrors(x.fields || {});
      toast.error('Could not save', errMsg(err));
    } finally {
      setSaving(false);
    }
  };
  const removePhoto = async () => {
    if (!(await confirm({ title: 'Remove profile photo?', confirm: 'Remove', danger: true }))) return;
    try {
      await api.del('/candidate/avatar');
      await refresh();
      reload();
      emitRefresh('profile');
    } catch (e) {
      toast.error('Failed', errMsg(e));
    }
  };

  return (
    <Screen title="Personal details" footer={<Button block loading={saving} disabled={!f} onClick={save}>Save changes</Button>}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading || !f ? (
        <div className="space-y-4 pt-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[52px]" />
          ))}
        </div>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pt-3">
          <div className="mb-6 flex items-center gap-4">
            <Avatar name={f.fullName} path={data?.profile.avatarPath} size={72} />
            <div className="flex flex-col items-start gap-1.5">
              <FilePick accept={IMG} onPick={av.upload}>
                <span className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-blue">
                  <Camera className="size-4" /> {av.busy ? 'Uploading…' : 'Change photo'}
                </span>
              </FilePick>
              {data?.profile.avatarPath && (
                <button onClick={removePhoto} className="text-[13.5px] font-medium text-bad">
                  Remove photo
                </button>
              )}
            </div>
          </div>
          <Input label="Full name" required value={f.fullName} onChange={set('fullName')} error={errors.fullName} />
          <Input label="Headline" value={f.headline} onChange={set('headline')} placeholder="e.g. Final-year CSE student · Full-stack developer" maxLength={120} />
          <Textarea label="About you" rows={4} value={f.summary} onChange={set('summary')} placeholder="A short professional summary" maxLength={1500} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="City" required list="hm-cities" value={f.city} onChange={set('city')} error={errors.city} />
            <Select label="State" required value={f.state} onChange={(v) => setV('state', v)} options={meta?.states || (f.state ? [f.state] : [])} placeholder="Select" error={errors.state} />
          </div>
          <datalist id="hm-cities">{meta?.cities.slice(0, 400).map((c) => <option key={c} value={c} />)}</datalist>
          <Input label="Country" value={f.country || 'India'} onChange={set('country')} />
          <Input label="Preferred work location" value={f.preferredLocation} onChange={set('preferredLocation')} placeholder="e.g. Pune or Remote" />
          <Select label="Current status" value={f.employmentStatus} onChange={(v) => setV('employmentStatus', v)} options={f.employmentStatus && !EMPLOYMENT.includes(f.employmentStatus) ? [f.employmentStatus, ...EMPLOYMENT] : EMPLOYMENT} placeholder="Select" />
          <Input label="Phone" type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} error={errors.phone} placeholder="+91 98765 43210" />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Gender"
              value={f.gender}
              onChange={(v) => setV('gender', v)}
              placeholder="Prefer not to say"
              options={[
                { value: 'female', label: 'Female' },
                { value: 'male', label: 'Male' },
                { value: 'non-binary', label: 'Non-binary' },
                { value: 'prefer-not-to-say', label: 'Prefer not to say' },
              ]}
            />
            <Input label="Date of birth" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} />
          </div>
          <div className="mt-1 flex gap-2.5 rounded-2xl bg-blue-50 p-3.5 text-[13px] leading-snug text-blue-600">
            <ShieldCheck className="size-5 shrink-0" />
            Gender, date of birth and phone are never used for matching — only your skills and evidence are.
          </div>
        </motion.div>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- Links + GitHub verification
const CHECK_TONE: Record<string, { tone: 'good' | 'warn' | 'bad' | 'gray'; label: string }> = {
  verified: { tone: 'good', label: 'Verified' },
  reachable: { tone: 'good', label: 'Reachable' },
  mismatch: { tone: 'warn', label: 'Skills mismatch' },
  not_found: { tone: 'bad', label: 'Not found' },
  unreachable: { tone: 'bad', label: 'Unreachable' },
  not_github: { tone: 'gray', label: 'Not GitHub' },
  error: { tone: 'bad', label: 'Check failed' },
};
export function CheckBadge({ c }: { c?: LinkCheck | null }) {
  if (!c) return null;
  const t = CHECK_TONE[c.status] || CHECK_TONE.error!;
  return (
    <Badge tone={t.tone} icon={t.tone === 'good' ? <BadgeCheck /> : <AlertTriangle />}>
      {t.label}
    </Badge>
  );
}

export function LinksScreen() {
  const toast = useToast();
  const { data, loading, error, reload } = useApi<ProfileData>('/candidate/profile');
  const [f, setF] = useState<{ githubUrl: string; linkedinUrl: string; portfolioUrl: string; otherLinks: { label: string; url: string }[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ profile: LinkCheck | null; projects: Record<string, LinkCheck> } | null>(null);
  useEffect(() => {
    if (data && !f) setF({ githubUrl: data.profile.githubUrl, linkedinUrl: data.profile.linkedinUrl, portfolioUrl: data.profile.portfolioUrl, otherLinks: data.profile.otherLinks || [] });
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!f) return;
    setSaving(true);
    try {
      await api.put('/candidate/links', { ...f, otherLinks: f.otherLinks.filter((l) => l.label.trim() && l.url.trim()) });
      toast.success('Links saved');
      emitRefresh('profile');
    } catch (e) {
      toast.error('Could not save', errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const verify = async () => {
    setChecking(true);
    try {
      const r = await api.post<{ profile: LinkCheck | null; projects: Record<string, LinkCheck> }>('/candidate/verify-links');
      setResult(r);
      toast.success('GitHub links checked');
    } catch (e) {
      toast.error('Check failed', errMsg(e));
    } finally {
      setChecking(false);
    }
  };

  return (
    <Screen title="GitHub & links" footer={<Button block loading={saving} disabled={!f} onClick={save}>Save links</Button>}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading || !f ? (
        <Skeleton className="mt-4 h-64" />
      ) : (
        <div className="pt-3">
          <Input label="GitHub profile" icon={<Github />} type="url" inputMode="url" autoCapitalize="none" placeholder="https://github.com/username" value={f.githubUrl} onChange={(e) => setF({ ...f, githubUrl: e.target.value })} />
          <Input label="LinkedIn" icon={<Linkedin />} type="url" inputMode="url" autoCapitalize="none" placeholder="https://linkedin.com/in/username" value={f.linkedinUrl} onChange={(e) => setF({ ...f, linkedinUrl: e.target.value })} />
          <Input label="Portfolio website" icon={<Globe />} type="url" inputMode="url" autoCapitalize="none" placeholder="https://…" value={f.portfolioUrl} onChange={(e) => setF({ ...f, portfolioUrl: e.target.value })} />
          <p className="mb-2 text-[13.5px] font-semibold text-ink">Other links</p>
          {f.otherLinks.map((l, i) => (
            <div key={i} className="mb-2 flex items-center gap-2">
              <input value={l.label} onChange={(e) => setF({ ...f, otherLinks: f.otherLinks.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} placeholder="Label" className="h-12 w-28 rounded-2xl bg-soft px-3 text-[15px] outline-none" />
              <input value={l.url} onChange={(e) => setF({ ...f, otherLinks: f.otherLinks.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} placeholder="https://" autoCapitalize="none" className="h-12 min-w-0 flex-1 rounded-2xl bg-soft px-3 text-[15px] outline-none" />
              <button aria-label="Remove" onClick={() => setF({ ...f, otherLinks: f.otherLinks.filter((_, j) => j !== i) })} className="flex size-10 items-center justify-center text-bad">
                <X className="size-5" />
              </button>
            </div>
          ))}
          {f.otherLinks.length < 10 && (
            <button onClick={() => setF({ ...f, otherLinks: [...f.otherLinks, { label: '', url: '' }] })} className="mb-6 flex items-center gap-1.5 text-[14px] font-semibold text-blue">
              <Plus className="size-4" /> Add a link
            </button>
          )}

          <Card className="mt-2 !bg-gradient-to-br from-blue-50 to-violet-50">
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-navy text-white">
                <Github className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-ink">GitHub evidence check</p>
                <p className="mt-0.5 text-[13px] leading-snug text-muted">We open your GitHub profile and project repos, and compare their languages with the skills you listed. Save your links first.</p>
              </div>
            </div>
            <Button className="mt-3" block variant="dark" loading={checking} icon={<BadgeCheck />} onClick={verify}>
              Check my GitHub links
            </Button>
          </Card>
          {result && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3 space-y-2.5">
              {result.profile && <CheckResult title="GitHub profile" c={result.profile} />}
              {Object.entries(result.projects).map(([id, c]) => (
                <CheckResult key={id} title={c.repo?.fullName || c.url} c={c} />
              ))}
              {!result.profile && !Object.keys(result.projects).length && <p className="text-center text-[13.5px] text-muted">No GitHub links found on your profile or projects.</p>}
            </motion.div>
          )}
        </div>
      )}
    </Screen>
  );
}

export function CheckResult({ title, c }: { title: string; c: LinkCheck }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate text-[14.5px] font-semibold text-ink">{title}</p>
        <CheckBadge c={c} />
      </div>
      <p className="mt-1 text-[13px] leading-snug text-muted">{c.message}</p>
      {c.repo && (
        <p className="mt-1.5 text-[12.5px] text-body">
          ★ {c.repo.stars} · {c.repo.languages.slice(0, 4).join(', ') || 'no languages'}
        </p>
      )}
      {c.profile && <p className="mt-1.5 text-[12.5px] text-body">{c.profile.publicRepos} public repos · {c.profile.languages.slice(0, 4).join(', ')}</p>}
      {!!c.matchedSkills.length && (
        <div className="mt-2 flex flex-wrap gap-1">
          {c.matchedSkills.map((s) => (
            <Badge key={s} tone="good">{s}</Badge>
          ))}
        </div>
      )}
      <button onClick={() => openUrl(c.url)} className="mt-2 text-[12.5px] font-semibold text-blue">
        Open link
      </button>
    </Card>
  );
}

// ---------------------------------------------------------------- Resume
export function ResumeScreen() {
  const nav = useNav();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, reload } = useApi<ProfileData>('/candidate/profile');
  const [busy, setBusy] = useState(false);
  const p = data?.profile;
  const upload = async (f: File) => {
    if (f.size > 5 * 1024 * 1024) return toast.error('File too large', 'Upload a resume under 5 MB.');
    setBusy(true);
    try {
      const r = await api.upload<{ resumeName: string; readable: boolean }>('/candidate/resume', f);
      await reload();
      emitRefresh('profile');
      if (r.readable) toast.success('Resume uploaded', 'You can auto-fill your profile from it now.');
      else toast.error('Uploaded, but we could not read the text', 'Use a text-based PDF or DOCX for auto-fill.');
    } catch (e) {
      toast.error('Upload failed', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Delete your resume?', text: 'Recruiters will no longer see it.', confirm: 'Delete', danger: true }))) return;
    try {
      await api.del('/candidate/resume');
      await reload();
      emitRefresh('profile');
      toast.success('Resume deleted');
    } catch (e) {
      toast.error('Failed', errMsg(e));
    }
  };
  return (
    <Screen title="Resume" large>
      {loading && !p ? (
        <Skeleton className="mt-4 h-52" />
      ) : (
        <div className="pt-4">
          {p?.resumeName ? (
            <Reveal>
              <Card>
                <div className="flex items-center gap-3">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-bad-50 text-bad">
                    <FileText className="size-7" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15.5px] font-bold text-ink">{p.resumeName}</p>
                    <p className={cn('mt-0.5 flex items-center gap-1 text-[13px] font-medium', p.resumeReadable ? 'text-good' : 'text-warn')}>
                      {p.resumeReadable ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
                      {p.resumeReadable ? 'Text readable — ready for auto-fill' : 'Text could not be read'}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <FilePick accept={DOC} onPick={upload}>
                    <span className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-blue-50 text-[14px] font-semibold text-blue-600">
                      <UploadCloud className="size-4" /> {busy ? 'Uploading…' : 'Replace'}
                    </span>
                  </FilePick>
                  <Button variant="danger" size="md" className="!h-11" icon={<Trash2 />} onClick={remove}>
                    Delete
                  </Button>
                </div>
              </Card>
            </Reveal>
          ) : (
            <FilePick accept={DOC} onPick={upload}>
              <motion.div whileTap={{ scale: 0.98 }} className="flex flex-col items-center rounded-[28px] border-2 border-dashed border-blue/40 bg-blue-50/40 px-6 py-10 text-center">
                <span className="grad-brand floaty mb-4 flex size-16 items-center justify-center rounded-[22px] text-white shadow-[var(--shadow-float)]">{busy ? <Loader2 className="size-7 animate-spin" /> : <UploadCloud className="size-7" />}</span>
                <p className="text-[17px] font-bold text-ink">{busy ? 'Uploading…' : 'Upload your resume'}</p>
                <p className="mt-1 text-[13.5px] text-muted">PDF or DOCX · up to 5 MB</p>
              </motion.div>
            </FilePick>
          )}
          <Card className="mt-4 !bg-gradient-to-br from-violet-50 to-blue-50">
            <div className="flex items-start gap-3">
              <Wand2 className="mt-0.5 size-6 shrink-0 text-violet" />
              <div>
                <p className="text-[15px] font-bold text-ink">Auto-fill your profile</p>
                <p className="mt-0.5 text-[13px] leading-snug text-muted">We copy your projects, internships, education, certifications and skills from the resume — word for word. You check and edit everything before saving.</p>
              </div>
            </div>
            <Button className="mt-3" block disabled={!p?.resumeReadable} icon={<Wand2 />} onClick={() => nav.push('autofill')}>
              Start auto-fill
            </Button>
          </Card>
        </div>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- Preferences
export function PreferencesScreen() {
  const toast = useToast();
  const meta = useMeta();
  const { data, loading } = useApi<ProfileData>('/candidate/profile');
  const [p, setP] = useState<ProfileData['preferences'] | null>(null);
  const [saving, setSaving] = useState(false);
  const [statesOpen, setStatesOpen] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (data && !p) setP(data.preferences);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!p) return;
    setSaving(true);
    try {
      await api.put('/candidate/preferences', p);
      toast.success('Preferences saved', 'Location requirements in jobs now use these.');
      emitRefresh('profile');
    } catch (e) {
      toast.error('Could not save', errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Screen title="Job preferences" footer={<Button block loading={saving} disabled={!p} onClick={save}>Save preferences</Button>}>
      {loading || !p ? (
        <Skeleton className="mt-4 h-72" />
      ) : (
        <div className="pt-3">
          <Chips
            label="Work mode"
            value={p.workModes}
            onChange={(v) => setP({ ...p, workModes: v })}
            options={[
              { value: 'remote', label: 'Remote' },
              { value: 'hybrid', label: 'Hybrid' },
              { value: 'onsite', label: 'On-site' },
            ]}
          />
          <Chips label="Job type" value={p.jobTypes} onChange={(v) => setP({ ...p, jobTypes: v })} options={['Full-time', 'Part-time', 'Internship', 'Contract']} />
          <div className="mb-4">
            <p className="mb-1.5 text-[13.5px] font-semibold text-ink">Preferred states</p>
            <button onClick={() => setStatesOpen(true)} className="flex min-h-[52px] w-full flex-wrap items-center gap-1.5 rounded-2xl bg-soft px-3 py-2 text-left">
              {p.preferredStates.length ? p.preferredStates.map((s) => <Badge key={s} tone="blue">{s}</Badge>) : <span className="px-1 text-[15px] text-faint">Any state — tap to choose</span>}
            </button>
          </div>
          <TagInput label="Preferred cities" value={p.preferredCities} onChange={(v) => setP({ ...p, preferredCities: v })} suggestions={meta?.cities || []} placeholder="Type a city" />
          <Card className="!py-1">
            <Toggle checked={p.openToRelocate} onChange={(v) => setP({ ...p, openToRelocate: v })} label="Open to relocate" sub="Match me with jobs outside my preferred locations too" />
          </Card>
        </div>
      )}
      <Sheet open={statesOpen} onClose={() => setStatesOpen(false)} title="Preferred states" full footer={<Button block onClick={() => setStatesOpen(false)}>Done{p?.preferredStates.length ? ` (${p.preferredStates.length})` : ''}</Button>}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search states" className="mb-3 h-11 w-full rounded-2xl bg-soft px-4 text-[15px] outline-none" />
        <div className="divide-y divide-line/70">
          {(meta?.states || [])
            .filter((s) => s.toLowerCase().includes(q.toLowerCase()))
            .map((s) => {
              const on = !!p?.preferredStates.includes(s);
              return (
                <button key={s} onClick={() => p && setP({ ...p, preferredStates: on ? p.preferredStates.filter((x) => x !== s) : [...p.preferredStates, s] })} className="flex w-full items-center justify-between py-3.5 text-left text-[15px]">
                  <span className={on ? 'font-semibold text-ink' : 'text-body'}>{s}</span>
                  <span className={cn('flex size-6 items-center justify-center rounded-lg border-2', on ? 'border-blue bg-blue text-white' : 'border-line')}>{on && <CheckCircle2 className="size-4" />}</span>
                </button>
              );
            })}
        </div>
      </Sheet>
    </Screen>
  );
}

// ---------------------------------------------------------------- Privacy
export function PrivacyScreen() {
  const toast = useToast();
  const { data, loading, setData } = useApi<ProfileData>('/candidate/profile');
  const p = data?.profile;
  const save = async (next: { visibility: 'visible' | 'hidden'; notifyOnDiscovery: boolean }) => {
    if (!data) return;
    const prev = data;
    setData({ ...data, profile: { ...data.profile, ...next } });
    try {
      await api.put('/candidate/privacy', next);
      toast.success(next.visibility === 'hidden' ? 'Profile hidden from recruiters' : 'Privacy settings saved');
      emitRefresh('profile');
    } catch (e) {
      setData(prev);
      toast.error('Could not save', errMsg(e));
    }
  };
  return (
    <Screen title="Privacy" large>
      {loading || !p ? (
        <Skeleton className="mt-4 h-40" />
      ) : (
        <div className="pt-4">
          <motion.div key={p.visibility} initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn('mb-4 flex items-center gap-3 rounded-[24px] p-4', p.visibility === 'visible' ? 'bg-good-50' : 'bg-soft')}>
            <ShieldCheck className={cn('size-8', p.visibility === 'visible' ? 'text-good' : 'text-muted')} />
            <p className="text-[14px] leading-snug text-body">{p.visibility === 'visible' ? 'Recruiters can find you in searches and shortlists.' : 'You are hidden. Recruiters cannot find or shortlist you.'}</p>
          </motion.div>
          <Card className="!py-1">
            <Toggle checked={p.visibility === 'visible'} onChange={(v) => save({ visibility: v ? 'visible' : 'hidden', notifyOnDiscovery: p.notifyOnDiscovery })} label="Visible to recruiters" sub="Appear in candidate search and AI shortlists" />
            <div className="h-px bg-line" />
            <Toggle checked={p.notifyOnDiscovery} onChange={(v) => save({ visibility: p.visibility, notifyOnDiscovery: v })} label="Tell me when I'm shortlisted" sub="Get a notification when a recruiter's shortlist includes you" />
          </Card>
          <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-faint">Your gender, date of birth, phone and email are never part of the matching input. Last updated {fmtDate(new Date().toISOString())}.</p>
        </div>
      )}
    </Screen>
  );
}
