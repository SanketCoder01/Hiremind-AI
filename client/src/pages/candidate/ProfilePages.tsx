import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Trash2, Save, FileText, Upload, Download, Github, Linkedin, Globe, Plus, X, Eye, EyeOff, CheckCircle2, AlertTriangle, Wand2 } from 'lucide-react';
import { Avatar, Card, CardHeader, ErrorState, PageHeader, Skeleton, Badge } from '../../components/ui/Feedback';
import { Button, IconButton } from '../../components/ui/Button';
import { ChoiceChips, Input, Select, Switch, TagInput, Textarea } from '../../components/ui/Field';
import { useConfirm, useToast } from '../../components/ui/Overlay';
import { PageTransition } from '../../components/fx';
import { AccountSecurity } from '../CommonPages';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle, useMeta } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { ResumeAutofillModal } from './ResumeAutofill';

interface ProfileData {
  profile: {
    fullName: string; email: string; emailVerified: boolean; phone: string; gender: string; dateOfBirth: string; city: string; state: string; country: string;
    preferredLocation: string; summary: string; employmentStatus: string; headline: string; avatarPath: string | null; githubUrl: string; linkedinUrl: string;
    portfolioUrl: string; otherLinks: { label: string; url: string }[]; resumeName: string | null; resumeReadable: boolean; visibility: 'visible' | 'hidden'; notifyOnDiscovery: boolean;
  };
  preferences: { preferredStates: string[]; preferredCities: string[]; workModes: string[]; jobTypes: string[]; openToRelocate: boolean };
}

function useProfile() {
  return useApi<ProfileData>('/candidate/profile');
}

function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-80" />
    </div>
  );
}

export function MyProfile() {
  useDocumentTitle('My profile');
  const { data, error, loading, reload } = useProfile();
  const meta = useMeta();
  const { refresh } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [f, setF] = useState<ProfileData['profile'] | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (data) setF(data.profile);
  }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !f) return <Loading />;

  const set = (k: keyof ProfileData['profile']) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.fullName.trim().length < 2) er.fullName = 'Full name is required';
    if (!f.city.trim()) er.city = 'City is required';
    if (!f.state) er.state = 'State is required';
    if (f.phone && !/^\+?[0-9 -]{7,15}$/.test(f.phone)) er.phone = 'Enter a valid phone number';
    setErrors(er);
    if (Object.keys(er).length) return toast.error('Please fix the highlighted fields');
    setSaving(true);
    try {
      await api.put('/candidate/profile', f);
      toast.success('Profile saved');
      refresh();
    } catch (err) {
      const e2 = err as ApiError;
      setErrors(e2.fields || {});
      toast.error('Could not save profile', e2.message);
    } finally {
      setSaving(false);
    }
  };
  const onAvatar = async (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast.error('Image is larger than 2 MB');
    setUploading(true);
    try {
      const r = await api.upload<{ avatarPath: string }>('/candidate/avatar', file);
      setF({ ...f, avatarPath: r.avatarPath });
      refresh();
      toast.success('Profile picture updated');
    } catch (e) {
      toast.error('Upload failed', (e as ApiError).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const removeAvatar = async () => {
    if (!(await confirm({ title: 'Remove profile picture?', message: 'Your initials will be shown instead.', confirmLabel: 'Remove' }))) return;
    await api.del('/candidate/avatar');
    setF({ ...f, avatarPath: null });
    refresh();
  };

  return (
    <PageTransition>
      <PageHeader title="My profile" description="Your basic details. Gender and date of birth are optional, never shown to recruiters and never used for matching." />
      <form onSubmit={save} noValidate className="space-y-5">
        <Card className="p-6">
          <div className="flex flex-wrap items-center gap-5">
            <Avatar name={f.fullName || '?'} path={f.avatarPath} size={84} />
            <div className="space-y-2">
              <p className="font-medium text-ink">Profile picture</p>
              <p className="text-[13px] text-muted">PNG, JPG or WEBP, up to 2 MB. Stored securely in Supabase Storage.</p>
              <div className="flex gap-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onAvatar(e.target.files?.[0])} />
                <Button size="sm" variant="secondary" loading={uploading} icon={<Camera className="size-3.5" />} onClick={() => fileRef.current?.click()}>
                  Upload photo
                </Button>
                {f.avatarPath && (
                  <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={removeAvatar}>
                    Remove
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Personal details" />
          <div className="grid gap-4 p-6 sm:grid-cols-2">
            <Input label="Full name" required value={f.fullName} onChange={set('fullName')} error={errors.fullName} />
            <Input label="Email" value={f.email} disabled hint={f.emailVerified ? 'Verified' : 'Not verified yet'} />
            <Input label="Phone number" value={f.phone} onChange={set('phone')} error={errors.phone} placeholder="+91 98765 43210" />
            <Input label="Professional headline" value={f.headline} onChange={set('headline')} placeholder="e.g. Full-stack developer · React, Node.js" />
            <Select label="Gender (optional)" value={f.gender} onChange={set('gender')} placeholder="Prefer not to say" options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'non-binary', label: 'Non-binary' }, { value: 'prefer-not-to-say', label: 'Prefer not to say' }]} />
            <Input label="Date of birth (optional)" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} max={new Date().toISOString().slice(0, 10)} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Location" description="Used for regional discovery and location requirements in JDs" />
          <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
            <Input label="Current city" required value={f.city} onChange={set('city')} error={errors.city} list="tl-cities" />
            <datalist id="tl-cities">{meta?.cities.map((c) => <option key={c} value={c} />)}</datalist>
            <Select label="State" required value={f.state} onChange={set('state')} error={errors.state} placeholder="Select state" options={meta?.states || []} />
            <Input label="Country" value={f.country} onChange={set('country')} />
            <Input label="Preferred work location" value={f.preferredLocation} onChange={set('preferredLocation')} placeholder="e.g. Pune or Bengaluru" />
          </div>
        </Card>
        <Card>
          <CardHeader title="About you" />
          <div className="grid gap-4 p-6 sm:grid-cols-[1fr_260px]">
            <Textarea label="Professional summary" rows={5} value={f.summary} onChange={set('summary')} hint={`${f.summary.length}/1500 — describe what you build and what you want to work on next.`} maxLength={1500} />
            <Select
              label="Current employment status"
              value={f.employmentStatus}
              onChange={set('employmentStatus')}
              placeholder="Select status"
              options={['Final-year student', 'Student', 'Fresher — open to work', 'Working professional', 'Freelancer', 'Between jobs']}
            />
          </div>
        </Card>
        <div className="sticky bottom-4 z-10 flex justify-end">
          <Button type="submit" size="lg" loading={saving} icon={<Save className="size-4" />} className="shadow-[var(--shadow-lift)]">
            Save profile
          </Button>
        </div>
      </form>
    </PageTransition>
  );
}

export function LinksPage() {
  useDocumentTitle('Portfolio & links');
  const { data, error, loading, reload } = useProfile();
  const toast = useToast();
  const confirm = useConfirm();
  const [links, setLinks] = useState({ githubUrl: '', linkedinUrl: '', portfolioUrl: '', otherLinks: [] as { label: string; url: string }[] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [autofill, setAutofill] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (data) setLinks({ githubUrl: data.profile.githubUrl, linkedinUrl: data.profile.linkedinUrl, portfolioUrl: data.profile.portfolioUrl, otherLinks: data.profile.otherLinks });
  }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  const isUrl = (u: string) => !u || /^https?:\/\/\S+\.\S+/.test(u);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    (['githubUrl', 'linkedinUrl', 'portfolioUrl'] as const).forEach((k) => !isUrl(links[k]) && (er[k] = 'Enter a full URL starting with https://'));
    links.otherLinks.forEach((l, i) => {
      if (!l.label.trim()) er[`other${i}`] = 'Add a label';
      else if (!isUrl(l.url) || !l.url) er[`other${i}`] = 'Enter a full URL';
    });
    setErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      await api.put('/candidate/links', links);
      toast.success('Links saved');
    } catch (err) {
      toast.error('Could not save links', (err as ApiError).message);
    } finally {
      setSaving(false);
    }
  };
  const uploadResume = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error('Resume must be 5 MB or smaller');
    setUploading(true);
    try {
      const r = await api.upload<{ resumeName: string; readable: boolean }>('/candidate/resume', file);
      toast[r.readable ? 'success' : 'info'](r.readable ? 'Resume uploaded and read' : 'Resume uploaded', r.readable ? 'Its contents now count as evidence in matching and recruiter search.' : 'We could not read text from this file (scanned PDF?). Recruiters can still download it.');
      reload();
      // Offer to fill the profile from the resume straight away.
      if (r.readable) setAutofill(true);
    } catch (e) {
      toast.error('Upload failed', (e as ApiError).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const removeResume = async () => {
    if (!(await confirm({ title: 'Remove your resume?', message: 'Recruiters will no longer be able to download it, and its text will stop counting in matching.', confirmLabel: 'Remove', tone: 'danger' }))) return;
    await api.del('/candidate/resume');
    toast.success('Resume removed');
    reload();
  };
  return (
    <PageTransition>
      <PageHeader title="Portfolio & links" description="Links are shown to recruiters as provided — Hiremind records them but does not verify them automatically." />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <form onSubmit={save} noValidate>
          <Card>
            <CardHeader title="Profiles and portfolio" />
            <div className="space-y-4 p-6">
              <Input label="GitHub" icon={<Github />} placeholder="https://github.com/username" value={links.githubUrl} onChange={(e) => setLinks({ ...links, githubUrl: e.target.value })} error={errors.githubUrl} />
              <Input label="LinkedIn" icon={<Linkedin />} placeholder="https://linkedin.com/in/username" value={links.linkedinUrl} onChange={(e) => setLinks({ ...links, linkedinUrl: e.target.value })} error={errors.linkedinUrl} />
              <Input label="Personal portfolio" icon={<Globe />} placeholder="https://yourname.dev" value={links.portfolioUrl} onChange={(e) => setLinks({ ...links, portfolioUrl: e.target.value })} error={errors.portfolioUrl} />
              <div>
                <p className="mb-2 text-[13px] font-medium text-ink">Other relevant links</p>
                <div className="space-y-2">
                  {links.otherLinks.map((l, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <Input wrapperClass="w-36" placeholder="Label" value={l.label} onChange={(e) => setLinks({ ...links, otherLinks: links.otherLinks.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                      <Input wrapperClass="flex-1" placeholder="https://" value={l.url} error={errors[`other${i}`]} onChange={(e) => setLinks({ ...links, otherLinks: links.otherLinks.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
                      <IconButton label="Remove link" className="mt-1" onClick={() => setLinks({ ...links, otherLinks: links.otherLinks.filter((_, j) => j !== i) })}>
                        <X className="size-4" />
                      </IconButton>
                    </div>
                  ))}
                </div>
                {links.otherLinks.length < 10 && (
                  <Button size="sm" variant="ghost" className="mt-2" icon={<Plus className="size-3.5" />} onClick={() => setLinks({ ...links, otherLinks: [...links.otherLinks, { label: '', url: '' }] })}>
                    Add link
                  </Button>
                )}
              </div>
              <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
                Save links
              </Button>
            </div>
          </Card>
        </form>
        <Card>
          <CardHeader title="Resume" description="PDF or DOCX, up to 5 MB. The text is read and used as evidence in matching." />
          <div className="p-6">
            {data.profile.resumeName ? (
              <div className="flex items-center gap-3 rounded-xl border border-line bg-mist/50 p-4">
                <FileText className="size-8 text-brand-600" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{data.profile.resumeName}</p>
                  {data.profile.resumeReadable ? (
                    <p className="flex items-center gap-1 text-[12.5px] text-brand-700">
                      <CheckCircle2 className="size-3.5" /> Text extracted — included in matching
                    </p>
                  ) : (
                    <p className="flex items-center gap-1 text-[12.5px] text-claim-600">
                      <AlertTriangle className="size-3.5" /> No readable text found
                    </p>
                  )}
                </div>
                <IconButton label="Download resume" onClick={() => api.download('/candidate/resume', data.profile.resumeName || 'resume')}>
                  <Download className="size-4" />
                </IconButton>
                <IconButton label="Remove resume" onClick={removeResume}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  uploadResume(e.dataTransfer.files?.[0]);
                }}
                className="flex w-full flex-col items-center rounded-xl border-2 border-dashed border-line px-4 py-10 text-center transition-colors hover:border-brand-300 hover:bg-brand-50/40"
              >
                <Upload className="size-6 text-brand-600" />
                <span className="mt-2 font-medium text-ink">Drop your resume here or browse</span>
                <span className="text-[13px] text-muted">PDF or DOCX</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => uploadResume(e.target.files?.[0])} />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" loading={uploading} icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>
                {data.profile.resumeName ? 'Replace resume' : 'Upload resume'}
              </Button>
              {data.profile.resumeName && data.profile.resumeReadable && (
                <Button icon={<Wand2 className="size-4" />} onClick={() => setAutofill(true)}>
                  Auto-fill profile from resume
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
      <ResumeAutofillModal open={autofill} onClose={() => setAutofill(false)} onSaved={reload} />
    </PageTransition>
  );
}

export function PreferencesPage() {
  useDocumentTitle('Preferences');
  const { data, error, loading, reload } = useProfile();
  const meta = useMeta();
  const toast = useToast();
  const [p, setP] = useState<ProfileData['preferences'] | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data) setP(data.preferences);
  }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !p) return <Loading />;
  const save = async () => {
    setSaving(true);
    try {
      await api.put('/candidate/preferences', p);
      toast.success('Preferences saved', 'Location requirements in JDs will now consider these.');
    } catch (e) {
      toast.error('Could not save', (e as ApiError).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <PageTransition>
      <PageHeader title="Preferences" description="Where and how you want to work. These are matched against JD location and employment-type requirements." />
      <Card>
        <div className="space-y-6 p-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <TagInput label="Preferred states" value={p.preferredStates} onChange={(v) => setP({ ...p, preferredStates: v.filter((s) => meta?.states.includes(s) ?? true) })} suggestions={meta?.states || []} placeholder="Start typing a state" hint="Choose from the list of Indian states" />
            <TagInput label="Preferred cities" value={p.preferredCities} onChange={(v) => setP({ ...p, preferredCities: v })} suggestions={meta?.cities || []} placeholder="e.g. Pune, Bengaluru" />
          </div>
          <ChoiceChips label="Preferred work mode" value={p.workModes} onChange={(v) => setP({ ...p, workModes: v })} options={[{ value: 'remote', label: 'Remote' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'onsite', label: 'On-site' }]} />
          <ChoiceChips label="Job type" value={p.jobTypes} onChange={(v) => setP({ ...p, jobTypes: v })} options={[{ value: 'Internship', label: 'Internship' }, { value: 'Full-time', label: 'Full-time' }, { value: 'Part-time', label: 'Part-time' }, { value: 'Contract', label: 'Contract' }]} />
          <Switch checked={p.openToRelocate} onChange={(v) => setP({ ...p, openToRelocate: v })} label="Open to relocation" description="You can still match roles outside your preferred locations." />
          <Button loading={saving} onClick={save} icon={<Save className="size-4" />}>
            Save preferences
          </Button>
        </div>
      </Card>
    </PageTransition>
  );
}

export function CandidateSettings() {
  useDocumentTitle('Account settings');
  const { data, error, loading, reload } = useProfile();
  const toast = useToast();
  const [priv, setPriv] = useState({ visibility: 'visible' as 'visible' | 'hidden', notifyOnDiscovery: true });
  useEffect(() => {
    if (data) setPriv({ visibility: data.profile.visibility, notifyOnDiscovery: data.profile.notifyOnDiscovery });
  }, [data]);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <Loading />;
  const update = async (next: typeof priv) => {
    const prev = priv;
    setPriv(next);
    try {
      await api.put('/candidate/privacy', next);
      toast.success(next.visibility === 'hidden' ? 'Profile hidden from recruiters' : 'Privacy settings saved');
    } catch (e) {
      setPriv(prev);
      toast.error('Could not save', (e as ApiError).message);
    }
  };
  return (
    <PageTransition>
      <PageHeader title="Account settings" description="Privacy, security and your data." />
      <Card className="mb-6 p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          {priv.visibility === 'visible' ? <Eye className="size-4 text-brand-600" /> : <EyeOff className="size-4 text-miss-600" />} Privacy
          <Badge tone={priv.visibility === 'visible' ? 'brand' : 'miss'}>{priv.visibility === 'visible' ? 'Visible' : 'Hidden'}</Badge>
        </h2>
        <div className="mt-5 space-y-5">
          <Switch checked={priv.visibility === 'visible'} onChange={(v) => update({ ...priv, visibility: v ? 'visible' : 'hidden' })} label="Show my profile to recruiters" description="When off, you are excluded from recruiter search, AI matching and the assistant. Recruiters already processing your application can still see it." />
          <Switch checked={priv.notifyOnDiscovery} onChange={(v) => update({ ...priv, notifyOnDiscovery: v })} label="Tell me when I appear in a shortlist" description="Adds an entry to your activity timeline. Recruiter names are not shared until they contact you." />
        </div>
      </Card>
      <AccountSecurity />
    </PageTransition>
  );
}
