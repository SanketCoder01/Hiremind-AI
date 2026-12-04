import { useMemo, useState, type ReactNode } from 'react';
import { Plus, Pencil, Trash2, GraduationCap, FolderGit2, Briefcase, Award, ExternalLink, Github, Globe, PlayCircle, Calendar, Sparkles, Wrench } from 'lucide-react';
import { Card, EmptyState, ErrorState, PageHeader, SkeletonCards, Badge } from '../../components/ui/Feedback';
import { Button, IconButton } from '../../components/ui/Button';
import { Input, Select, TagInput, Textarea } from '../../components/ui/Field';
import { Modal, useConfirm, useToast } from '../../components/ui/Overlay';
import { AnimatedList, PageTransition, SpotlightCard } from '../../components/fx';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle, useFreshIds, useMeta } from '../../lib/hooks';
import { fmtMonth } from '../../lib/utils';
import { LinkCheckBadge } from '../../components/shared';

type FieldType = 'text' | 'textarea' | 'year' | 'month' | 'tags' | 'url' | 'select' | 'urls' | 'number';
interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  options?: { value: string; label: string }[];
  span?: 2;
  suggest?: 'skills';
}
interface Config {
  name: 'education' | 'projects' | 'internships' | 'certifications' | 'skills';
  title: string;
  singular: string;
  description: string;
  icon: ReactNode;
  emptyText: string;
  fields: FieldDef[];
  render: (item: any) => ReactNode;
  validate?: (v: any) => Record<string, string>;
}

const thisYear = new Date().getFullYear();
const isUrl = (u?: string) => !u || /^https?:\/\/\S+\.\S+/.test(u);

function LinkPill({ href, icon, label }: { href?: string | null; icon: ReactNode; label: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 rounded-md bg-mist px-2 py-1 text-[12.5px] text-body hover:text-brand-700 [&_svg]:size-3.5">
      {icon}
      {label}
      <ExternalLink className="!size-3 text-muted" />
    </a>
  );
}

const CONFIGS: Record<string, Config> = {
  education: {
    name: 'education',
    title: 'Education',
    singular: 'education',
    description: 'Degrees and diplomas. The highest level and specialization are matched against JD education requirements.',
    icon: <GraduationCap />,
    emptyText: 'Add your degree so recruiters can match education requirements.',
    fields: [
      { key: 'degree', label: 'Degree', type: 'text', required: true, placeholder: 'e.g. B.Tech, B.E., MCA, M.Sc' },
      { key: 'specialization', label: 'Specialization', type: 'text', placeholder: 'e.g. Computer Science and Engineering' },
      { key: 'institution', label: 'Institution', type: 'text', required: true, placeholder: 'College name' },
      { key: 'university', label: 'University', type: 'text' },
      { key: 'startYear', label: 'Start year', type: 'year' },
      { key: 'graduationYear', label: 'Graduation year', type: 'year', required: true },
      { key: 'score', label: 'CGPA / percentage', type: 'text', placeholder: 'e.g. 8.6 CGPA or 82%' },
      { key: 'coursework', label: 'Relevant coursework', type: 'textarea', span: 2, placeholder: 'Data Structures, DBMS, Machine Learning…' },
    ],
    validate: (v) => {
      const e: Record<string, string> = {};
      if (v.startYear && v.graduationYear && Number(v.startYear) > Number(v.graduationYear)) e.graduationYear = 'Graduation year must be after start year';
      return e;
    },
    render: (i) => (
      <>
        <p className="font-semibold text-ink">
          {i.degree}
          {i.specialization ? ` — ${i.specialization}` : ''}
        </p>
        <p className="text-[14px] text-body">
          {i.institution}
          {i.university ? `, ${i.university}` : ''}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-muted">
          <span>
            {i.startYear ? `${i.startYear} – ` : ''}
            {i.graduationYear}
          </span>
          {i.score && <span>{i.score}</span>}
        </p>
        {i.coursework && <p className="mt-2 text-[13px] text-muted">Coursework: {i.coursework}</p>}
      </>
    ),
  },
  projects: {
    name: 'projects',
    title: 'Projects',
    singular: 'project',
    description: 'Your strongest evidence. Describe what you built and how — technologies mentioned in descriptions are detected as demonstrated skills.',
    icon: <FolderGit2 />,
    emptyText: 'Projects are the most important evidence recruiters see. Add your first one.',
    fields: [
      { key: 'title', label: 'Project title', type: 'text', required: true, span: 2 },
      { key: 'description', label: 'Description', type: 'textarea', required: true, span: 2, hint: 'Use action verbs: “Built…”, “Deployed… on AWS”, “Containerized… with Docker”. Min 20 characters.' },
      { key: 'technologies', label: 'Technologies used', type: 'tags', suggest: 'skills' },
      { key: 'skillsDemonstrated', label: 'Skills demonstrated', type: 'tags', suggest: 'skills' },
      { key: 'startDate', label: 'Start date', type: 'month' },
      { key: 'endDate', label: 'End date', type: 'month', hint: 'Leave empty if ongoing' },
      { key: 'githubUrl', label: 'GitHub URL', type: 'url', placeholder: 'https://github.com/…' },
      { key: 'liveUrl', label: 'Live project URL', type: 'url' },
      { key: 'demoUrl', label: 'Demo video URL', type: 'url' },
      { key: 'images', label: 'Project image URLs (optional)', type: 'urls', hint: 'Paste image links, one per entry' },
    ],
    validate: (v) => {
      const e: Record<string, string> = {};
      if ((v.description || '').trim().length < 20) e.description = 'Describe the project in at least 20 characters';
      if (v.startDate && v.endDate && v.startDate > v.endDate) e.endDate = 'End date must be after start date';
      return e;
    },
    render: (i) => (
      <>
        <p className="font-semibold text-ink">{i.title}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted">
          <Calendar className="size-3" /> {i.startDate ? `${fmtMonth(i.startDate)} – ${fmtMonth(i.endDate)}` : 'Dates not set'}
        </p>
        <p className="mt-2 whitespace-pre-line text-[14px] text-body">{i.description}</p>
        {(i.technologies.length > 0 || i.skillsDemonstrated.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[...new Set<string>([...i.technologies, ...i.skillsDemonstrated])].map((t) => (
              <span key={t} className="rounded-md bg-brand-50 px-2 py-0.5 text-[12px] text-brand-800">
                {t}
              </span>
            ))}
          </div>
        )}
        {i.images?.length > 0 && (
          <div className="mt-3 flex gap-2 overflow-x-auto">
            {i.images.map((src: string) => (
              <img key={src} src={src} alt={`${i.title} screenshot`} loading="lazy" className="h-20 w-32 shrink-0 rounded-lg border border-line object-cover" />
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <LinkPill href={i.githubUrl} icon={<Github />} label="Repository" />
          <LinkPill href={i.liveUrl} icon={<Globe />} label="Live" />
          <LinkPill href={i.demoUrl} icon={<PlayCircle />} label="Demo" />
        </div>
      </>
    ),
  },
  internships: {
    name: 'internships',
    title: 'Internships & experience',
    singular: 'experience',
    description: 'Internships and jobs carry the most weight as evidence. Internships count at half weight toward years of experience.',
    icon: <Briefcase />,
    emptyText: 'Add internships, part-time or full-time roles.',
    fields: [
      { key: 'organization', label: 'Organization', type: 'text', required: true },
      { key: 'role', label: 'Job role', type: 'text', required: true },
      { key: 'kind', label: 'Type', type: 'select', required: true, options: [{ value: 'internship', label: 'Internship' }, { value: 'full-time', label: 'Full-time' }, { value: 'part-time', label: 'Part-time' }, { value: 'freelance', label: 'Freelance' }] },
      { key: 'technologies', label: 'Technologies used', type: 'tags', suggest: 'skills' },
      { key: 'startDate', label: 'Start date', type: 'month', required: true },
      { key: 'endDate', label: 'End date', type: 'month', hint: 'Leave empty if current' },
      { key: 'responsibilities', label: 'Responsibilities', type: 'textarea', span: 2 },
      { key: 'achievements', label: 'Achievements', type: 'textarea', span: 2 },
      { key: 'links', label: 'Supporting links', type: 'urls', span: 2 },
    ],
    validate: (v) => (v.startDate && v.endDate && v.startDate > v.endDate ? { endDate: 'End date must be after start date' } : {}),
    render: (i) => (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-ink">{i.role}</p>
          <Badge tone={i.kind === 'internship' ? 'info' : 'brand'}>{i.kind}</Badge>
        </div>
        <p className="text-[14px] text-body">{i.organization}</p>
        <p className="mt-0.5 text-[12.5px] text-muted">
          {fmtMonth(i.startDate)} – {fmtMonth(i.endDate)}
        </p>
        {i.responsibilities && <p className="mt-2 whitespace-pre-line text-[14px] text-body">{i.responsibilities}</p>}
        {i.achievements && <p className="mt-2 text-[13.5px] text-ink">Achievements: {i.achievements}</p>}
        {i.technologies.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {i.technologies.map((t: string) => (
              <span key={t} className="rounded-md bg-brand-50 px-2 py-0.5 text-[12px] text-brand-800">
                {t}
              </span>
            ))}
          </div>
        )}
        {i.links.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {i.links.map((l: string) => (
              <LinkPill key={l} href={l} icon={<Globe />} label={l.replace(/^https?:\/\//, '').slice(0, 30)} />
            ))}
          </div>
        )}
      </>
    ),
  },
  certifications: {
    name: 'certifications',
    title: 'Certifications',
    singular: 'certification',
    description: 'Certificates back up skill claims. Verification links are shown to recruiters as provided, not verified.',
    icon: <Award />,
    emptyText: 'Add certifications such as AWS, Google or Microsoft credentials.',
    fields: [
      { key: 'name', label: 'Certification name', type: 'text', required: true, span: 2 },
      { key: 'issuer', label: 'Issuing organization', type: 'text', required: true },
      { key: 'issueDate', label: 'Issue date', type: 'month' },
      { key: 'credentialId', label: 'Credential ID', type: 'text' },
      { key: 'verificationUrl', label: 'Verification URL', type: 'url' },
    ],
    render: (i) => (
      <>
        <p className="font-semibold text-ink">{i.name}</p>
        <p className="text-[14px] text-body">{i.issuer}</p>
        <p className="mt-0.5 text-[12.5px] text-muted">
          {i.issueDate ? `Issued ${fmtMonth(i.issueDate)}` : 'Issue date not set'}
          {i.credentialId ? ` · Credential ${i.credentialId}` : ''}
        </p>
        <div className="mt-2">
          <LinkPill href={i.verificationUrl} icon={<Award />} label="Verification link" />
        </div>
      </>
    ),
  },
};

function emptyValues(cfg: Config) {
  const v: Record<string, any> = {};
  for (const f of cfg.fields) v[f.key] = f.type === 'tags' || f.type === 'urls' ? [] : f.type === 'select' ? f.options?.[0].value : '';
  return v;
}

export function CollectionPage({ name }: { name: keyof typeof CONFIGS }) {
  const cfg = CONFIGS[name];
  useDocumentTitle(cfg.title);
  const { data, loading, error, reload, setData } = useApi<{ items: any[] }>(`/candidate/collections/${cfg.name}`, [cfg.name]);
  const [editing, setEditing] = useState<any | null>(null);
  const fresh = useFreshIds(data?.items);
  const confirm = useConfirm();
  const toast = useToast();
  const [checking, setChecking] = useState(false);
  // GitHub evidence check for the candidate's own project links.
  const checkLinks = async () => {
    setChecking(true);
    try {
      const r = await api.post<{ projects: Record<string, any> }>('/candidate/verify-links');
      const all = Object.values(r.projects);
      const ok = all.filter((x: any) => x.status === 'verified' || x.status === 'reachable').length;
      if (!all.length) toast.info('No links to check', 'Add a GitHub or live link to a project first.');
      else toast.success('Links checked', `${ok} of ${all.length} project link${all.length === 1 ? '' : 's'} verified. Recruiters see the same result.`);
      reload();
    } catch (e) {
      toast.error('Could not check links', (e as ApiError).message);
    } finally {
      setChecking(false);
    }
  };
  const remove = async (item: any) => {
    if (!(await confirm({ title: `Delete this ${cfg.singular}?`, message: 'It will no longer count as evidence in matching.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api.del(`/candidate/collections/${cfg.name}/${item.id}`);
      setData((d) => (d ? { items: d.items.filter((x) => x.id !== item.id) } : d));
      toast.success(`${cfg.singular[0].toUpperCase() + cfg.singular.slice(1)} deleted`);
    } catch (e) {
      toast.error('Could not delete', (e as ApiError).message);
    }
  };
  return (
    <PageTransition>
      <PageHeader
        title={cfg.title}
        description={cfg.description}
        actions={
          <>
            {cfg.name === 'projects' && !!data?.items.length && (
              <Button variant="secondary" icon={<Github className="size-4" />} loading={checking} onClick={checkLinks}>
                Check my GitHub links
              </Button>
            )}
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ ...emptyValues(cfg), id: null })}>
              Add {cfg.singular}
            </Button>
          </>
        }
      />
      {loading && !data ? (
        <SkeletonCards count={2} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.items.length ? (
        <EmptyState
          icon={cfg.icon}
          title={`No ${cfg.title.toLowerCase()} yet`}
          description={cfg.emptyText}
          action={
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ ...emptyValues(cfg), id: null })}>
              Add {cfg.singular}
            </Button>
          }
        />
      ) : (
        <AnimatedList className="space-y-3">
          {data.items.map((item) => (
            <SpotlightCard key={item.id} className={`tl-lift rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] ${fresh.has(item.id) ? 'tl-new' : ''}`}>
              <div className="flex gap-4 p-5">
                <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 sm:flex [&_svg]:size-5">{cfg.icon}</span>
                <div className="min-w-0 flex-1">
                  {cfg.render(item)}
                  {cfg.name === 'projects' && (item.githubUrl || item.liveUrl || item.demoUrl) && (
                    <div className="mt-2">
                      <LinkCheckBadge check={item.linkCheck} detail />
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 gap-1 self-start">
                  <IconButton label={`Edit ${cfg.singular}`} onClick={() => setEditing({ ...emptyValues(cfg), ...item })}>
                    <Pencil className="size-4" />
                  </IconButton>
                  <IconButton label={`Delete ${cfg.singular}`} onClick={() => remove(item)} className="hover:text-miss-600">
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </div>
            </SpotlightCard>
          ))}
        </AnimatedList>
      )}
      <EditModal cfg={cfg} value={editing} onClose={() => setEditing(null)} onSaved={() => (setEditing(null), reload())} />
    </PageTransition>
  );
}

function EditModal({ cfg, value, onClose, onSaved }: { cfg: Config; value: any | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<any>(value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const meta = useMeta();
  const toast = useToast();
  const skillNames = useMemo(() => meta?.skills.map((s) => s.name) || [], [meta]);
  const [lastValue, setLastValue] = useState<any>(null);
  if (value !== lastValue) {
    setLastValue(value);
    setV(value);
    setErrors({});
  }
  if (!v) return <Modal open={false} onClose={onClose} title="" />;
  const set = (k: string, val: unknown) => setV({ ...v, [k]: val });

  const save = async () => {
    const er: Record<string, string> = {};
    for (const f of cfg.fields) {
      const val = v[f.key];
      if (f.required && (val === '' || val === null || val === undefined)) er[f.key] = `${f.label} is required`;
      if (f.type === 'url' && !isUrl(val)) er[f.key] = 'Enter a full URL starting with https://';
      if (f.type === 'urls' && (val as string[]).some((u) => !isUrl(u))) er[f.key] = 'Every link must be a full URL';
      if (f.type === 'year' && val && (Number(val) < 1970 || Number(val) > thisYear + 8)) er[f.key] = 'Enter a valid year';
    }
    Object.assign(er, cfg.validate?.(v) || {});
    setErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    const body: Record<string, unknown> = {};
    for (const f of cfg.fields) body[f.key] = f.type === 'year' ? (v[f.key] ? Number(v[f.key]) : null) : v[f.key];
    try {
      if (v.id) await api.put(`/candidate/collections/${cfg.name}/${v.id}`, body);
      else await api.post(`/candidate/collections/${cfg.name}`, body);
      toast.success(v.id ? 'Changes saved' : `${cfg.singular[0].toUpperCase() + cfg.singular.slice(1)} added`, cfg.name === 'projects' ? 'Recruiters will see this as evidence.' : undefined);
      onSaved();
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields || {});
      toast.error('Could not save', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!value}
      onClose={onClose}
      size="lg"
      title={v.id ? `Edit ${cfg.singular}` : `Add ${cfg.singular}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={save}>
            {v.id ? 'Save changes' : `Add ${cfg.singular}`}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {cfg.fields.map((f) => {
          const common = { label: f.label, required: f.required, error: errors[f.key], hint: f.hint, placeholder: f.placeholder };
          const wrap = f.span === 2 ? 'sm:col-span-2' : '';
          if (f.type === 'textarea') return <Textarea key={f.key} {...common} wrapperClass={wrap} rows={4} value={v[f.key] || ''} onChange={(e) => set(f.key, e.target.value)} />;
          if (f.type === 'select') return <Select key={f.key} {...common} wrapperClass={wrap} options={f.options || []} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />;
          if (f.type === 'tags' || f.type === 'urls')
            return (
              <div key={f.key} className={wrap}>
                <TagInput label={f.label} hint={f.hint} error={errors[f.key]} value={v[f.key] || []} onChange={(x) => set(f.key, x)} suggestions={f.suggest === 'skills' ? skillNames : []} placeholder={f.type === 'urls' ? 'Paste a link and press Enter' : 'Type and press Enter'} />
              </div>
            );
          if (f.type === 'month') return <Input key={f.key} {...common} wrapperClass={wrap} type="month" value={(v[f.key] || '').slice(0, 7)} onChange={(e) => set(f.key, e.target.value)} />;
          if (f.type === 'year') return <Input key={f.key} {...common} wrapperClass={wrap} type="number" min={1970} max={thisYear + 8} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />;
          return <Input key={f.key} {...common} wrapperClass={wrap} type={f.type === 'url' ? 'url' : 'text'} value={v[f.key] || ''} onChange={(e) => set(f.key, e.target.value)} />;
        })}
      </div>
    </Modal>
  );
}

export const EducationPage = () => <CollectionPage name="education" />;
export const ProjectsPage = () => <CollectionPage name="projects" />;
export const ExperiencePage = () => <CollectionPage name="internships" />;
export const CertificationsPage = () => <CollectionPage name="certifications" />;

// ---------------- Skills ----------------
interface SkillItem {
  id: string;
  name: string;
  category: string;
  proficiency: string;
  years: number;
}

export function SkillsPage() {
  useDocumentTitle('Skills');
  const meta = useMeta();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload, setData } = useApi<{ items: SkillItem[] }>('/candidate/collections/skills');
  const hidden = useApi<{ hiddenSkills: { skill: string; sourceTitle: string; confidence: string }[] }>('/candidate/overview');
  const [form, setForm] = useState({ name: '', category: '', proficiency: 'intermediate', years: '1' });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<SkillItem | null>(null);
  const freshSkills = useFreshIds(data?.items);

  const categoryOf = (name: string) => meta?.skills.find((s) => s.name.toLowerCase() === name.trim().toLowerCase())?.category;
  const add = async (name = form.name, extra?: Partial<typeof form>) => {
    if (!name.trim()) return setErr('Enter a skill');
    setSaving(true);
    setErr('');
    try {
      const f = { ...form, ...extra };
      await api.post('/candidate/collections/skills', { name, category: f.category || categoryOf(name) || undefined, proficiency: f.proficiency, years: Number(f.years) || 0 });
      setForm({ name: '', category: '', proficiency: 'intermediate', years: '1' });
      toast.success(`${name} added`);
      reload();
      hidden.reload();
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setSaving(false);
    }
  };
  const saveEdit = async () => {
    if (!edit) return;
    try {
      await api.put(`/candidate/collections/skills/${edit.id}`, { name: edit.name, category: edit.category, proficiency: edit.proficiency, years: Number(edit.years) || 0 });
      toast.success('Skill updated');
      setEdit(null);
      reload();
    } catch (e) {
      toast.error('Could not update', (e as ApiError).message);
    }
  };
  const remove = async (s: SkillItem) => {
    if (!(await confirm({ title: `Remove ${s.name}?`, message: 'Evidence in your projects will still be detected, but it will be labelled as AI-inferred instead of confirmed.', confirmLabel: 'Remove', tone: 'danger' }))) return;
    await api.del(`/candidate/collections/skills/${s.id}`);
    setData((d) => (d ? { items: d.items.filter((x) => x.id !== s.id) } : d));
    hidden.reload();
  };
  const grouped = useMemo(() => {
    const m = new Map<string, SkillItem[]>();
    for (const s of data?.items || []) (m.get(s.category) || m.set(s.category, []).get(s.category)!).push(s);
    return [...m.entries()];
  }, [data]);
  const cats = meta?.skillCategories || [];
  const profTone = (p: string) => (p === 'expert' || p === 'advanced' ? 'bg-brand-600' : p === 'intermediate' ? 'bg-brand-400' : 'bg-brand-200');
  const profWidth = { beginner: '25%', intermediate: '50%', advanced: '75%', expert: '100%' } as Record<string, string>;

  return (
    <PageTransition>
      <PageHeader title="Skills" description="Listed skills are treated as claims. Back them up with projects and internships to have them counted as demonstrated." />
      <Card className="mb-5 p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_100px_auto]"
        >
          <Input label="Skill" list="tl-skill-list" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, category: categoryOf(e.target.value) || form.category })} placeholder="e.g. React, Docker, SQL" error={err} />
          <datalist id="tl-skill-list">{meta?.skills.map((s) => <option key={s.name} value={s.name} />)}</datalist>
          <Select label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Auto-detect" options={cats} />
          <Select label="Proficiency" value={form.proficiency} onChange={(e) => setForm({ ...form, proficiency: e.target.value })} options={['beginner', 'intermediate', 'advanced', 'expert'].map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))} />
          <Input label="Years" type="number" min={0} max={40} step={0.5} value={form.years} onChange={(e) => setForm({ ...form, years: e.target.value })} />
          <Button type="submit" loading={saving} icon={<Plus className="size-4" />} className="h-11">
            Add skill
          </Button>
        </form>
      </Card>

      {hidden.data && hidden.data.hiddenSkills.length > 0 && (
        <Card className="mb-5 border-brand-100 bg-brand-50/50 p-5">
          <p className="flex items-center gap-2 font-medium text-ink">
            <Sparkles className="size-4 text-brand-600" /> Found in your projects and internships, but not listed here
          </p>
          <p className="mt-1 text-[13.5px] text-muted">Recruiters see these as AI-inferred. Adding them confirms you have the skill.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {hidden.data.hiddenSkills.map((h) => (
              <button key={h.skill} onClick={() => add(h.skill, { category: '', proficiency: 'intermediate', years: '1' })} className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white px-3 py-1.5 text-[13px] text-brand-800 hover:bg-brand-100" title={`From ${h.sourceTitle}`}>
                <Plus className="size-3.5" /> {h.skill}
              </button>
            ))}
          </div>
        </Card>
      )}

      {loading && !data ? (
        <SkeletonCards count={2} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !grouped.length ? (
        <EmptyState icon={<Wrench />} title="No skills yet" description="Add technical skills, languages, frameworks, databases, cloud, AI/ML, tools and soft skills." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {grouped.map(([cat, items]) => (
            <Card key={cat} className="p-5">
              <h3 className="text-[15px] font-semibold">
                {cat} <span className="font-normal text-muted">({items.length})</span>
              </h3>
              <ul className="mt-3 space-y-2.5">
                {items.map((s) => (
                  <li key={s.id} className={`group flex items-center gap-3 rounded-lg ${freshSkills.has(s.id) ? 'tl-new -mx-2 px-2 py-1' : ''}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-medium text-ink">{s.name}</span>
                        <span className="text-[12px] capitalize text-muted">
                          {s.proficiency}
                          {s.years ? ` · ${s.years} yr` : ''}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-mist-2">
                        <div className={`h-full rounded-full ${profTone(s.proficiency)}`} style={{ width: profWidth[s.proficiency] || '50%' }} />
                      </div>
                    </div>
                    <div className="flex opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <IconButton label={`Edit ${s.name}`} onClick={() => setEdit(s)}>
                        <Pencil className="size-3.5" />
                      </IconButton>
                      <IconButton label={`Remove ${s.name}`} onClick={() => remove(s)}>
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={`Edit ${edit?.name || 'skill'}`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdit}>Save changes</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-4">
            <Select label="Category" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} options={cats} />
            <Select label="Proficiency" value={edit.proficiency} onChange={(e) => setEdit({ ...edit, proficiency: e.target.value })} options={['beginner', 'intermediate', 'advanced', 'expert'].map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))} />
            <Input label="Years of experience" type="number" min={0} max={40} step={0.5} value={String(edit.years)} onChange={(e) => setEdit({ ...edit, years: Number(e.target.value) })} />
          </div>
        )}
      </Modal>
    </PageTransition>
  );
}
