import { useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap, FolderGit2, Briefcase, Award, Wrench, Plus, Trash2, Calendar, Github, ExternalLink, Pencil, Sparkles, BadgeCheck, Building2 } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, useMeta } from '../../lib/hooks';
import { emitRefresh, type Params } from '../../lib/nav';
import { cn, fmtMonth } from '../../lib/utils';
import { haptic, openUrl } from '../../lib/env';
import type { LinkCheck } from '../../lib/types';
import { Badge, Button, Card, Empty, ErrorBox, Reveal, SkeletonList } from '../../ui/core';
import { Chips, Input, Select, TagInput, Textarea } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useConfirm, useToast } from '../../ui/Sheet';
import { CheckBadge } from './Profile';

type FieldType = 'text' | 'textarea' | 'year' | 'month' | 'tags' | 'url' | 'select' | 'urls';
interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  options?: { value: string; label: string }[];
  half?: boolean;
  suggest?: boolean;
}
interface Config {
  name: 'education' | 'projects' | 'internships' | 'certifications';
  title: string;
  singular: string;
  icon: ReactNode;
  emptyText: string;
  fields: FieldDef[];
  validate?: (v: any) => Record<string, string>;
  render: (i: any) => ReactNode;
}

const thisYear = new Date().getFullYear();
const isUrl = (v: unknown) => !v || /^https?:\/\/\S+\.\S+/.test(String(v));
const dates = (a?: string | null, b?: string | null) => (a ? `${fmtMonth(a)} – ${fmtMonth(b)}` : 'Dates not set');

export const COLLECTIONS: Record<string, Config> = {
  education: {
    name: 'education',
    title: 'Education',
    singular: 'education',
    icon: <GraduationCap />,
    emptyText: 'Add your degree, college and graduation year. Recruiters filter by education level.',
    fields: [
      { key: 'degree', label: 'Degree', type: 'text', required: true, placeholder: 'e.g. B.Tech' },
      { key: 'specialization', label: 'Specialization', type: 'text', placeholder: 'e.g. Computer Science' },
      { key: 'institution', label: 'College / institution', type: 'text', required: true },
      { key: 'university', label: 'University', type: 'text' },
      { key: 'startYear', label: 'Start year', type: 'year', half: true },
      { key: 'graduationYear', label: 'Graduation year', type: 'year', required: true, half: true },
      { key: 'score', label: 'CGPA / percentage', type: 'text', placeholder: 'e.g. 8.6 CGPA' },
      { key: 'coursework', label: 'Relevant coursework', type: 'textarea' },
    ],
    validate: (v): Record<string, string> => (v.startYear && v.graduationYear && Number(v.startYear) > Number(v.graduationYear) ? { graduationYear: 'Graduation year must be after start year' } : {}),
    render: (i) => (
      <>
        <p className="text-[15.5px] font-bold text-ink">
          {i.degree}
          {i.specialization ? ` — ${i.specialization}` : ''}
        </p>
        <p className="mt-0.5 text-[13.5px] text-body">{i.institution}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge icon={<Calendar />}>{i.startYear ? `${i.startYear} – ` : ''}{i.graduationYear}</Badge>
          {i.score && <Badge tone="good">{i.score}</Badge>}
        </div>
      </>
    ),
  },
  projects: {
    name: 'projects',
    title: 'Projects',
    singular: 'project',
    icon: <FolderGit2 />,
    emptyText: 'Projects are your strongest evidence. Add what you built, the tech used and the GitHub link.',
    fields: [
      { key: 'title', label: 'Project title', type: 'text', required: true },
      { key: 'description', label: 'Description', type: 'textarea', required: true, hint: 'What did you build and what was your role? (20+ characters)' },
      { key: 'technologies', label: 'Technologies', type: 'tags', suggest: true },
      { key: 'skillsDemonstrated', label: 'Skills demonstrated', type: 'tags', suggest: true },
      { key: 'startDate', label: 'Start', type: 'month', half: true },
      { key: 'endDate', label: 'End', type: 'month', half: true, hint: 'Empty = ongoing' },
      { key: 'githubUrl', label: 'GitHub repository', type: 'url', placeholder: 'https://github.com/…' },
      { key: 'liveUrl', label: 'Live project URL', type: 'url' },
      { key: 'demoUrl', label: 'Demo video URL', type: 'url' },
      { key: 'images', label: 'Image links (optional)', type: 'urls' },
    ],
    validate: (v) => {
      const e: Record<string, string> = {};
      if ((v.description || '').trim().length < 20) e.description = 'Describe the project in at least 20 characters';
      if (v.startDate && v.endDate && v.startDate > v.endDate) e.endDate = 'End must be after start';
      return e;
    },
    render: (i) => (
      <>
        <div className="flex items-start justify-between gap-2">
          <p className="text-[15.5px] font-bold leading-snug text-ink">{i.title}</p>
          <CheckBadge c={i.linkCheck as LinkCheck | null} />
        </div>
        <p className="mt-0.5 text-[12.5px] text-muted">{dates(i.startDate, i.endDate)}</p>
        <p className="mt-2 line-clamp-3 whitespace-pre-line text-[13.5px] leading-snug text-body">{i.description}</p>
        {!!i.technologies?.length && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {i.technologies.slice(0, 8).map((t: string) => (
              <Badge key={t} tone="blue">{t}</Badge>
            ))}
          </div>
        )}
        {(i.githubUrl || i.liveUrl) && (
          <div className="mt-3 flex gap-2">
            {i.githubUrl && (
              <span role="button" onClick={(e) => { e.stopPropagation(); openUrl(i.githubUrl); }} className="inline-flex items-center gap-1 rounded-full bg-navy px-3 py-1.5 text-[12px] font-semibold text-white">
                <Github className="size-3.5" /> GitHub
              </span>
            )}
            {i.liveUrl && (
              <span role="button" onClick={(e) => { e.stopPropagation(); openUrl(i.liveUrl); }} className="inline-flex items-center gap-1 rounded-full bg-soft px-3 py-1.5 text-[12px] font-semibold text-ink">
                <ExternalLink className="size-3.5" /> Live
              </span>
            )}
          </div>
        )}
      </>
    ),
  },
  internships: {
    name: 'internships',
    title: 'Internships & experience',
    singular: 'experience',
    icon: <Briefcase />,
    emptyText: 'Add internships and jobs. Responsibilities and technologies count as evidence of your skills.',
    fields: [
      { key: 'role', label: 'Role', type: 'text', required: true, placeholder: 'e.g. Web Developer Intern' },
      { key: 'organization', label: 'Company / organization', type: 'text', required: true },
      {
        key: 'kind',
        label: 'Type',
        type: 'select',
        required: true,
        options: [
          { value: 'internship', label: 'Internship' },
          { value: 'full-time', label: 'Full-time' },
          { value: 'part-time', label: 'Part-time' },
          { value: 'freelance', label: 'Freelance' },
        ],
      },
      { key: 'startDate', label: 'Start', type: 'month', required: true, half: true },
      { key: 'endDate', label: 'End', type: 'month', half: true, hint: 'Empty = ongoing' },
      { key: 'responsibilities', label: 'Responsibilities', type: 'textarea' },
      { key: 'technologies', label: 'Technologies', type: 'tags', suggest: true },
      { key: 'achievements', label: 'Achievements', type: 'textarea' },
      { key: 'links', label: 'Links (certificate, work samples)', type: 'urls' },
    ],
    validate: (v): Record<string, string> => (v.startDate && v.endDate && v.startDate > v.endDate ? { endDate: 'End must be after start' } : {}),
    render: (i) => (
      <>
        <p className="text-[15.5px] font-bold leading-snug text-ink">{i.role}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[13.5px] text-body">
          <Building2 className="size-3.5 text-muted" /> {i.organization}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="violet" className="capitalize">{i.kind}</Badge>
          <Badge icon={<Calendar />}>{dates(i.startDate, i.endDate)}</Badge>
        </div>
        {i.responsibilities && <p className="mt-2 line-clamp-3 whitespace-pre-line text-[13.5px] leading-snug text-body">{i.responsibilities}</p>}
      </>
    ),
  },
  certifications: {
    name: 'certifications',
    title: 'Certifications',
    singular: 'certification',
    icon: <Award />,
    emptyText: 'Add courses and certifications with a verification link if you have one.',
    fields: [
      { key: 'name', label: 'Certification name', type: 'text', required: true },
      { key: 'issuer', label: 'Issued by', type: 'text', required: true, placeholder: 'e.g. Coursera, AWS, NPTEL' },
      { key: 'issueDate', label: 'Issue date', type: 'month', half: true },
      { key: 'credentialId', label: 'Credential ID', type: 'text', half: true },
      { key: 'verificationUrl', label: 'Verification link', type: 'url' },
    ],
    render: (i) => (
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-warn-50 text-warn">
          <Award className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-bold leading-snug text-ink">{i.name}</p>
          <p className="mt-0.5 text-[13px] text-muted">
            {i.issuer}
            {i.issueDate ? ` · ${fmtMonth(i.issueDate)}` : ''}
          </p>
          {i.verificationUrl && (
            <span role="button" onClick={(e) => { e.stopPropagation(); openUrl(i.verificationUrl); }} className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-semibold text-blue">
              <BadgeCheck className="size-3.5" /> Verify
            </span>
          )}
        </div>
      </div>
    ),
  },
};

const blank = (cfg: Config) => Object.fromEntries(cfg.fields.map((f) => [f.key, f.type === 'tags' || f.type === 'urls' ? [] : f.type === 'select' ? f.options?.[0]?.value || '' : '']));

export function CollectionScreen({ params }: { params: Params }) {
  const cfg = COLLECTIONS[params.name as string] || COLLECTIONS.projects!;
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<{ items: any[] }>(`/candidate/collections/${cfg.name}`, [cfg.name]);
  const [edit, setEdit] = useState<any | null>(null);
  const items = data?.items || [];

  const remove = async (item: any) => {
    if (!(await confirm({ title: `Delete this ${cfg.singular}?`, text: 'This cannot be undone.', confirm: 'Delete', danger: true }))) return;
    try {
      await api.del(`/candidate/collections/${cfg.name}/${item.id}`);
      toast.success('Deleted');
      setEdit(null);
      reload();
      emitRefresh('profile');
    } catch (e) {
      toast.error('Could not delete', errMsg(e));
    }
  };

  return (
    <div className="relative h-full">
      <Screen title={cfg.title} large onRefresh={reload} subtitle={items.length ? `${items.length} added · tap to edit` : undefined}>
        <div className="pt-4">
          {error && <ErrorBox message={error} onRetry={reload} />}
          {loading && !data ? (
            <SkeletonList rows={3} />
          ) : !items.length ? (
            <Empty icon={cfg.icon} title={`No ${cfg.title.toLowerCase()} yet`} text={cfg.emptyText} action={<Button icon={<Plus />} onClick={() => setEdit(blank(cfg))}>Add {cfg.singular}</Button>} />
          ) : (
            <div className="space-y-3 pb-20">
              <AnimatePresence initial={false}>
                {items.map((it, i) => (
                  <motion.div key={it.id} layout exit={{ opacity: 0, scale: 0.9 }}>
                    <Reveal i={i}>
                      <Card onClick={() => setEdit({ ...blank(cfg), ...it })}>{cfg.render(it)}</Card>
                    </Reveal>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </Screen>
      {items.length > 0 && <Fab onClick={() => setEdit(blank(cfg))} label={`Add ${cfg.singular}`} />}
      <ItemSheet cfg={cfg} value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); emitRefresh('profile'); }} onDelete={remove} />
    </div>
  );
}

export function Fab({ onClick, label, icon = <Plus />, raised }: { onClick: () => void; label: string; icon?: ReactNode; raised?: boolean }) {
  return (
    <motion.button
      initial={{ scale: 0, rotate: -90 }}
      animate={{ scale: 1, rotate: 0 }}
      whileTap={{ scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.2 }}
      onClick={() => {
        haptic('medium');
        onClick();
      }}
      aria-label={label}
      className={cn('grad-brand absolute right-5 z-20', raised ? 'bottom-[calc(max(env(safe-area-inset-bottom),10px)+90px)]' : 'bottom-[max(env(safe-area-inset-bottom),20px)]', ' flex h-14 items-center gap-2 rounded-full pl-5 pr-6 text-[15px] font-semibold text-white shadow-[var(--shadow-float)] [&_svg]:size-5')}
    >
      {icon} {label}
    </motion.button>
  );
}

function ItemSheet({ cfg, value, onClose, onSaved, onDelete }: { cfg: Config; value: any | null; onClose: () => void; onSaved: () => void; onDelete: (i: any) => void }) {
  const toast = useToast();
  const meta = useMeta();
  const skillNames = useMemo(() => meta?.skills.map((s) => s.name) || [], [meta]);
  const [v, setV] = useState<any>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [last, setLast] = useState<any>(null);
  if (value !== last) {
    setLast(value);
    setV(value);
    setErrors({});
  }
  const set = (k: string, val: unknown) => setV((s: any) => ({ ...s, [k]: val }));

  const save = async () => {
    if (!v) return;
    const er: Record<string, string> = {};
    for (const f of cfg.fields) {
      const val = v[f.key];
      if (f.required && (val === '' || val === null || val === undefined)) er[f.key] = `${f.label} is required`;
      if (f.type === 'url' && !isUrl(val)) er[f.key] = 'Enter a full URL starting with https://';
      if (f.type === 'urls' && (val as string[]).some((u) => !isUrl(u))) er[f.key] = 'Every link must start with https://';
      if (f.type === 'year' && val && (Number(val) < 1970 || Number(val) > thisYear + 8)) er[f.key] = 'Enter a valid year';
    }
    Object.assign(er, cfg.validate?.(v) || {});
    setErrors(er);
    if (Object.keys(er).length) return haptic('warning');
    const body: Record<string, unknown> = {};
    for (const f of cfg.fields) body[f.key] = f.type === 'year' ? (v[f.key] ? Number(v[f.key]) : null) : v[f.key] ?? '';
    setSaving(true);
    try {
      if (v.id) await api.put(`/candidate/collections/${cfg.name}/${v.id}`, body);
      else await api.post(`/candidate/collections/${cfg.name}`, body);
      toast.success(v.id ? 'Changes saved' : `${cfg.singular[0]!.toUpperCase() + cfg.singular.slice(1)} added`, cfg.name === 'projects' ? 'Recruiters will see this as evidence.' : undefined);
      onSaved();
    } catch (e) {
      setErrors((e as { fields?: Record<string, string> }).fields || {});
      toast.error('Could not save', errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const fieldEl = (f: FieldDef) => {
    const val = v?.[f.key];
    const common = { label: f.label, required: f.required, error: errors[f.key], hint: f.hint };
    if (f.type === 'textarea') return <Textarea key={f.key} {...common} rows={f.key === 'description' || f.key === 'responsibilities' ? 6 : 3} value={val || ''} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.type === 'select') return <Select key={f.key} {...common} value={val || ''} onChange={(x) => set(f.key, x)} options={f.options || []} />;
    if (f.type === 'tags' || f.type === 'urls') return <TagInput key={f.key} label={f.label} hint={errors[f.key] || f.hint} value={val || []} onChange={(x) => set(f.key, x)} suggestions={f.suggest ? skillNames : []} placeholder={f.type === 'urls' ? 'https://… then Enter' : 'Type and press Enter'} />;
    return (
      <Input
        key={f.key}
        {...common}
        type={f.type === 'year' ? 'number' : f.type === 'month' ? 'month' : f.type === 'url' ? 'url' : 'text'}
        inputMode={f.type === 'year' ? 'numeric' : f.type === 'url' ? 'url' : undefined}
        autoCapitalize={f.type === 'url' ? 'none' : undefined}
        placeholder={f.placeholder}
        value={val ?? ''}
        onChange={(e) => set(f.key, e.target.value)}
      />
    );
  };
  // Pair up half-width fields.
  const rows: ReactNode[] = [];
  for (let i = 0; i < cfg.fields.length; i++) {
    const f = cfg.fields[i]!;
    const n = cfg.fields[i + 1];
    if (f.half && n?.half) {
      rows.push(
        <div key={f.key} className="grid grid-cols-2 gap-3">
          {fieldEl(f)}
          {fieldEl(n)}
        </div>
      );
      i++;
    } else rows.push(fieldEl(f));
  }

  return (
    <Sheet
      open={!!value}
      onClose={onClose}
      full
      title={v?.id ? `Edit ${cfg.singular}` : `Add ${cfg.singular}`}
      footer={
        <div className="flex gap-2">
          {v?.id && (
            <Button variant="danger" className="!px-4" aria-label="Delete" onClick={() => onDelete(v)}>
              <Trash2 className="size-5" />
            </Button>
          )}
          <Button block loading={saving} onClick={save} icon={v?.id ? <Pencil /> : <Plus />}>
            {v?.id ? 'Save changes' : `Add ${cfg.singular}`}
          </Button>
        </div>
      }
    >
      <div className="pt-1">{v && rows}</div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Skills
interface SkillItem {
  id: string;
  name: string;
  category: string;
  proficiency: string;
  years: number;
}
const LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'expert', label: 'Expert' },
];
const LEVEL_N: Record<string, number> = { beginner: 1, intermediate: 2, advanced: 3, expert: 4 };

export function SkillsScreen() {
  const toast = useToast();
  const confirm = useConfirm();
  const meta = useMeta();
  const { data, loading, error, reload } = useApi<{ items: SkillItem[] }>('/candidate/collections/skills');
  const hidden = useApi<{ hiddenSkills: { skill: string; sourceTitle: string; confidence: string }[] }>('/candidate/overview');
  const [edit, setEdit] = useState<{ id?: string; name: string; category: string; proficiency: string; years: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const items = data?.items || [];
  const have = new Set(items.map((s) => s.name.toLowerCase()));
  const catOf = (n: string) => meta?.skills.find((s) => s.name.toLowerCase() === n.toLowerCase())?.category || '';
  const groups = items.reduce<Record<string, SkillItem[]>>((acc, s) => {
    (acc[s.category || 'Other'] ||= []).push(s);
    return acc;
  }, {});
  const suggestions = (hidden.data?.hiddenSkills || []).filter((h) => !have.has(h.skill.toLowerCase()));
  const matches = q.trim() ? (meta?.skills || []).filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase()) && !have.has(s.name.toLowerCase())).slice(0, 8) : [];

  const quickAdd = async (name: string) => {
    try {
      await api.post('/candidate/collections/skills', { name, category: catOf(name) || undefined, proficiency: 'intermediate', years: 1 });
      haptic('success');
      setQ('');
      reload();
      hidden.reload();
      emitRefresh('profile');
    } catch (e) {
      toast.error('Could not add', errMsg(e));
    }
  };
  const save = async () => {
    if (!edit || !edit.name.trim()) return;
    setSaving(true);
    try {
      const body = { name: edit.name.trim(), category: edit.category || catOf(edit.name) || undefined, proficiency: edit.proficiency, years: Number(edit.years) || 0 };
      if (edit.id) await api.put(`/candidate/collections/skills/${edit.id}`, body);
      else await api.post('/candidate/collections/skills', body);
      toast.success(edit.id ? 'Skill updated' : 'Skill added');
      setEdit(null);
      reload();
      emitRefresh('profile');
    } catch (e) {
      toast.error('Could not save', errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!edit?.id || !(await confirm({ title: `Remove ${edit.name}?`, confirm: 'Remove', danger: true }))) return;
    try {
      await api.del(`/candidate/collections/skills/${edit.id}`);
      setEdit(null);
      reload();
      emitRefresh('profile');
    } catch (e) {
      toast.error('Could not remove', errMsg(e));
    }
  };

  return (
    <div className="relative h-full">
      <Screen title="Skills" large onRefresh={reload} subtitle={`${items.length} skills`}>
        <div className="sticky top-0 z-10 -mx-4 bg-white/95 px-4 pb-2 pt-3 backdrop-blur">
          <div className="relative">
            <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && q.trim() && quickAdd(matches[0]?.name || q.trim())} placeholder="Search & add a skill…" className="h-12 w-full rounded-2xl bg-soft px-4 text-[15px] outline-none placeholder:text-faint" />
          </div>
          <AnimatePresence>
            {q.trim() && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 flex flex-wrap gap-2">
                {matches.map((s) => (
                  <button key={s.name} onClick={() => quickAdd(s.name)} className="tap rounded-full bg-blue px-3.5 py-2 text-[13.5px] font-semibold text-white">
                    + {s.name}
                  </button>
                ))}
                {!matches.some((m) => m.name.toLowerCase() === q.trim().toLowerCase()) && !have.has(q.trim().toLowerCase()) && (
                  <button onClick={() => setEdit({ name: q.trim(), category: '', proficiency: 'intermediate', years: '1' })} className="tap rounded-full border border-dashed border-blue px-3.5 py-2 text-[13.5px] font-semibold text-blue">
                    + Add "{q.trim()}"
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {error && <ErrorBox message={error} onRetry={reload} />}
        {suggestions.length > 0 && (
          <Reveal>
            <div className="mt-3 rounded-[22px] bg-gradient-to-br from-violet-50 to-blue-50 p-4">
              <p className="flex items-center gap-1.5 text-[14px] font-bold text-ink">
                <Sparkles className="size-4 text-violet" /> Found in your projects
              </p>
              <p className="mt-0.5 text-[12.5px] text-muted">Tap to add — they're backed by your own work.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {suggestions.slice(0, 12).map((h) => (
                  <button key={h.skill} onClick={() => quickAdd(h.skill)} className="tap rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-violet shadow-sm">
                    + {h.skill}
                  </button>
                ))}
              </div>
            </div>
          </Reveal>
        )}
        {loading && !data ? (
          <div className="mt-4">
            <SkeletonList rows={3} />
          </div>
        ) : !items.length ? (
          <Empty icon={<Wrench />} title="No skills yet" text="Search above to add skills like React, Python or SQL." />
        ) : (
          Object.entries(groups).map(([cat, list], gi) => (
            <Reveal key={cat} i={gi}>
              <p className="mb-2 mt-5 text-[12.5px] font-semibold uppercase tracking-wide text-faint">{cat}</p>
              <div className="flex flex-wrap gap-2">
                {list.map((s) => (
                  <motion.button
                    key={s.id}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setEdit({ id: s.id, name: s.name, category: s.category, proficiency: s.proficiency, years: String(s.years) })}
                    className="flex items-center gap-2 rounded-2xl border border-line bg-white py-2 pl-3.5 pr-3 shadow-sm"
                  >
                    <span className="text-[14px] font-semibold text-ink">{s.name}</span>
                    <span className="flex gap-0.5">
                      {[1, 2, 3, 4].map((n) => (
                        <span key={n} className={cn('h-3 w-1 rounded-full', n <= (LEVEL_N[s.proficiency] || 2) ? 'bg-blue' : 'bg-line')} />
                      ))}
                    </span>
                  </motion.button>
                ))}
              </div>
            </Reveal>
          ))
        )}
      </Screen>
      <Sheet
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? edit.name : 'Add skill'}
        footer={
          <div className="flex gap-2">
            {edit?.id && (
              <Button variant="danger" className="!px-4" aria-label="Remove" onClick={remove}>
                <Trash2 className="size-5" />
              </Button>
            )}
            <Button block loading={saving} onClick={save}>
              {edit?.id ? 'Save' : 'Add skill'}
            </Button>
          </div>
        }
      >
        {edit && (
          <>
            {!edit.id && <Input label="Skill" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}
            <Chips label="Level" multi={false} value={[edit.proficiency]} onChange={(v) => v[0] && setEdit({ ...edit, proficiency: v[0] })} options={LEVELS} />
            <Input label="Years of experience" type="number" inputMode="decimal" min={0} max={40} step={0.5} value={edit.years} onChange={(e) => setEdit({ ...edit, years: e.target.value })} />
            {meta && <Select label="Category" value={edit.category || catOf(edit.name)} onChange={(v) => setEdit({ ...edit, category: v })} options={meta.skillCategories} placeholder="Auto" />}
          </>
        )}
      </Sheet>
    </div>
  );
}
