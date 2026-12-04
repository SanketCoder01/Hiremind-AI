/** Resume auto-fill: everything copied from the resume word for word; tick, edit, then save. */
import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, FolderGit2, Briefcase, GraduationCap, Award, Wrench, Link2, FileText, AlertTriangle, ChevronDown, Wand2 } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { emitRefresh, useNav } from '../../lib/nav';
import { cn } from '../../lib/utils';
import { haptic } from '../../lib/env';
import { Badge, Button, Empty, ErrorBox, Skeleton } from '../../ui/core';
import { Input, Select, TagInput, Textarea } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { useToast } from '../../ui/Sheet';

interface Project { title: string; description: string; technologies: string[]; startDate?: string; endDate?: string; githubUrl?: string; liveUrl?: string; missing?: string[] }
interface Internship { organization: string; role: string; kind: string; startDate: string; endDate?: string; responsibilities?: string; technologies: string[]; missing?: string[] }
interface Suggestions {
  skills: string[];
  education: { degree: string; specialization?: string; institution: string; startYear?: number; graduationYear: number; score?: string }[];
  projects: Project[];
  internships: Internship[];
  certifications: { name: string; issuer: string; issueDate?: string }[];
  links: { githubUrl?: string; linkedinUrl?: string; portfolioUrl?: string };
  summary?: string;
}
type Section = 'skills' | 'education' | 'projects' | 'internships' | 'certifications';

const ym = (v?: string) => !v || /^\d{4}-\d{2}$/.test(v);
function projectErrors(p: Project) {
  const e: Record<string, string> = {};
  if ((p.title || '').trim().length < 2) e.title = 'Add the project title';
  if ((p.description || '').trim().length < 20) e.description = 'At least 20 characters';
  if (!ym(p.startDate)) e.startDate = 'Pick a month';
  if (!ym(p.endDate)) e.endDate = 'Pick a month';
  if (p.startDate && p.endDate && p.startDate > p.endDate) e.endDate = 'End must be after start';
  return e;
}
function internErrors(i: Internship) {
  const e: Record<string, string> = {};
  if ((i.role || '').trim().length < 2) e.role = 'Add your role';
  if ((i.organization || '').trim().length < 2) e.organization = 'Add the company';
  if (!i.startDate || !/^\d{4}-\d{2}$/.test(i.startDate)) e.startDate = 'Start month is required';
  if (!ym(i.endDate)) e.endDate = 'Pick a month';
  if (i.startDate && i.endDate && i.startDate > i.endDate) e.endDate = 'End must be after start';
  return e;
}

function Tick({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={on ? 'Untick' : 'Tick'}
      onClick={(e) => {
        e.stopPropagation();
        haptic('light');
        onClick();
      }}
      className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors', on ? 'border-blue bg-blue text-white' : 'border-line bg-white')}
    >
      <AnimatePresence>{on && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check className="size-4" strokeWidth={3} /></motion.span>}</AnimatePresence>
    </button>
  );
}

function Head({ icon, title, count, note }: { icon: ReactNode; title: string; count: number; note?: string }) {
  if (!count) return null;
  return (
    <div className="mb-2.5 mt-6">
      <p className="flex items-center gap-2 text-[16px] font-bold text-ink [&_svg]:size-5 [&_svg]:text-blue">
        {icon} {title} <span className="font-medium text-muted">({count})</span>
      </p>
      {note && <p className="mt-0.5 text-[12.5px] text-muted">{note}</p>}
    </div>
  );
}

function ItemCard({ on, onToggle, title, sub, problems, open, onOpen, children }: { on: boolean; onToggle: () => void; title: string; sub?: ReactNode; problems: number; open?: boolean; onOpen?: () => void; children?: ReactNode }) {
  return (
    <motion.div layout className={cn('mb-2.5 overflow-hidden rounded-[20px] border-2 transition-colors', !on ? 'border-line bg-white opacity-60' : problems ? 'border-[#e3b341] bg-[#fffaf0]' : 'border-blue/25 bg-blue-50/40')}>
      <div className="flex items-start gap-3 p-3.5" onClick={onOpen}>
        <Tick on={on} onClick={onToggle} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold leading-snug text-ink">{title}</p>
          {sub && <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{sub}</div>}
          {on && problems > 0 && (
            <p className="mt-1.5 flex items-center gap-1 text-[12.5px] font-semibold text-[#9a6b00]">
              <AlertTriangle className="size-3.5" /> {problems === 1 ? '1 detail missing' : `${problems} details missing`} — tap to fill in
            </p>
          )}
        </div>
        {onOpen && <ChevronDown className={cn('mt-1 size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')} />}
      </div>
      <AnimatePresence initial={false}>
        {open && children && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="border-t border-line/60 bg-white px-3.5 pb-1 pt-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function AutofillScreen() {
  const nav = useNav();
  const toast = useToast();
  const { data: raw, loading, error, reload } = useApi<{ suggestions: Suggestions }>('/candidate/resume/autofill');
  const [data, setData] = useState<Suggestions | null>(null);
  if (raw && !data) setData(raw.suggestions);
  const [off, setOff] = useState<Record<string, Set<number>>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [linksOn, setLinksOn] = useState(true);
  const [summaryOn, setSummaryOn] = useState(true);
  const [saving, setSaving] = useState(false);

  const isOn = (s: Section, i: number) => !off[s]?.has(i);
  const toggle = (s: Section, i: number) =>
    setOff((o) => {
      const set = new Set(o[s] || []);
      set.has(i) ? set.delete(i) : set.add(i);
      return { ...o, [s]: set };
    });
  const pick = <T,>(s: Section, list: T[]) => list.filter((_, i) => isOn(s, i));
  const setP = (i: number, patch: Partial<Project>) => setData((d) => (d ? { ...d, projects: d.projects.map((p, j) => (j === i ? { ...p, ...patch } : p)) } : d));
  const setI = (i: number, patch: Partial<Internship>) => setData((d) => (d ? { ...d, internships: d.internships.map((p, j) => (j === i ? { ...p, ...patch } : p)) } : d));

  const hasLinks = !!data && Object.values(data.links).some(Boolean);
  const total = data ? data.skills.length + data.education.length + data.projects.length + data.internships.length + data.certifications.length + (hasLinks ? 1 : 0) + (data.summary ? 1 : 0) : 0;
  const selected = data
    ? pick('skills', data.skills).length + pick('education', data.education).length + pick('projects', data.projects).length + pick('internships', data.internships).length + pick('certifications', data.certifications).length + (hasLinks && linksOn ? 1 : 0) + (data.summary && summaryOn ? 1 : 0)
    : 0;

  const save = async () => {
    if (!data) return;
    const badP = data.projects.findIndex((p, i) => isOn('projects', i) && Object.keys(projectErrors(p)).length);
    const badI = data.internships.findIndex((x, i) => isOn('internships', i) && Object.keys(internErrors(x)).length);
    if (badP >= 0 || badI >= 0) {
      setOpen(badP >= 0 ? `p${badP}` : `i${badI}`);
      return toast.error('Some details are missing', 'Fill in the highlighted fields, or untick that item.');
    }
    setSaving(true);
    try {
      const r = await api.post<{ total: number; skipped: { section: string; label: string; reason: string }[] }>('/candidate/resume/autofill/apply', {
        skills: pick('skills', data.skills),
        education: pick('education', data.education),
        projects: pick('projects', data.projects).map(({ missing: _m, ...p }) => ({ ...p, startDate: p.startDate || '', endDate: p.endDate || '', githubUrl: p.githubUrl || '', liveUrl: p.liveUrl || '' })),
        internships: pick('internships', data.internships).map(({ missing: _m, ...x }) => ({ ...x, endDate: x.endDate || '' })),
        certifications: pick('certifications', data.certifications),
        links: linksOn ? data.links : {},
        summary: summaryOn ? data.summary : undefined,
      });
      if (r.total) toast.success(`Added ${r.total} item${r.total === 1 ? '' : 's'} to your profile 🎉`, r.skipped.length ? `${r.skipped.length} skipped (already there or invalid)` : 'You can edit everything later.');
      else toast.info('Nothing new was added', 'Everything was already in your profile.');
      emitRefresh('profile');
      nav.pop();
    } catch (e) {
      toast.error('Could not save', errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title="Auto-fill"
      large
      subtitle="Copied from your resume, word for word. Tap a project or internship to edit it."
      footer={data && total ? <Button block loading={saving} disabled={!selected} icon={<Wand2 />} onClick={save}>Save {selected} selected</Button> : undefined}
    >
      {error ? (
        <div className="pt-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      ) : loading || !data ? (
        <div className="space-y-3 pt-5">
          <div className="flex items-center gap-3 rounded-2xl bg-violet-50 p-4 text-[14px] font-medium text-violet">
            <Wand2 className="size-5 animate-pulse" /> Reading your resume…
          </div>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : !total ? (
        <Empty icon={<Check />} title="You're all set" text="Everything we found in your resume is already in your profile." />
      ) : (
        <div className="pb-4">
          <Head icon={<FolderGit2 />} title="Projects" count={data.projects.length} note="Description and bullet points kept exactly as written." />
          {data.projects.map((p, i) => {
            const e = projectErrors(p);
            const k = `p${i}`;
            return (
              <ItemCard key={k} on={isOn('projects', i)} onToggle={() => toggle('projects', i)} open={open === k} onOpen={() => setOpen(open === k ? null : k)} problems={Object.keys(e).length} title={p.title || 'Untitled project'} sub={<>{p.startDate ? `${p.startDate} – ${p.endDate || 'Present'}` : ''}{p.technologies.length ? ` · ${p.technologies.join(', ')}` : ''}</>}>
                <Input label="Project title" required value={p.title} onChange={(ev) => setP(i, { title: ev.target.value })} error={e.title} />
                <Textarea label="Description" required rows={6} value={p.description} onChange={(ev) => setP(i, { description: ev.target.value })} error={e.description} />
                <TagInput label="Technologies" value={p.technologies} onChange={(v) => setP(i, { technologies: v })} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Start" type="month" value={p.startDate || ''} onChange={(ev) => setP(i, { startDate: ev.target.value })} error={e.startDate} />
                  <Input label="End" type="month" value={p.endDate || ''} onChange={(ev) => setP(i, { endDate: ev.target.value })} error={e.endDate} hint="Empty = ongoing" />
                </div>
                <Input label="GitHub link" type="url" autoCapitalize="none" value={p.githubUrl || ''} onChange={(ev) => setP(i, { githubUrl: ev.target.value })} placeholder="https://github.com/…" />
                <Input label="Live link" type="url" autoCapitalize="none" value={p.liveUrl || ''} onChange={(ev) => setP(i, { liveUrl: ev.target.value })} placeholder="https://…" />
              </ItemCard>
            );
          })}

          <Head icon={<Briefcase />} title="Internships & experience" count={data.internships.length} note="Responsibilities kept exactly as written." />
          {data.internships.map((x, i) => {
            const e = internErrors(x);
            const k = `i${i}`;
            return (
              <ItemCard key={k} on={isOn('internships', i)} onToggle={() => toggle('internships', i)} open={open === k} onOpen={() => setOpen(open === k ? null : k)} problems={Object.keys(e).length} title={`${x.role || 'Role?'} at ${x.organization || 'Company?'}`} sub={x.startDate ? `${x.startDate} – ${x.endDate || 'Present'}` : 'Start month not in resume'}>
                <Input label="Role" required value={x.role} onChange={(ev) => setI(i, { role: ev.target.value })} error={e.role} />
                <Input label="Company / organization" required value={x.organization} onChange={(ev) => setI(i, { organization: ev.target.value })} error={e.organization} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Start" type="month" required value={x.startDate || ''} onChange={(ev) => setI(i, { startDate: ev.target.value })} error={e.startDate} />
                  <Input label="End" type="month" value={x.endDate || ''} onChange={(ev) => setI(i, { endDate: ev.target.value })} error={e.endDate} hint="Empty = ongoing" />
                </div>
                <Select
                  label="Type"
                  value={x.kind}
                  onChange={(v) => setI(i, { kind: v })}
                  options={[
                    { value: 'internship', label: 'Internship' },
                    { value: 'full-time', label: 'Full-time' },
                    { value: 'part-time', label: 'Part-time' },
                    { value: 'freelance', label: 'Freelance' },
                  ]}
                />
                <Textarea label="Responsibilities" rows={6} value={x.responsibilities || ''} onChange={(ev) => setI(i, { responsibilities: ev.target.value })} />
                <TagInput label="Technologies" value={x.technologies} onChange={(v) => setI(i, { technologies: v })} />
              </ItemCard>
            );
          })}

          {data.skills.length > 0 && (
            <>
              <Head icon={<Wrench />} title="Skills" count={data.skills.length} note="Tap to include or exclude." />
              <div className="flex flex-wrap gap-2">
                {data.skills.map((s, i) => (
                  <motion.button key={s} whileTap={{ scale: 0.92 }} onClick={() => toggle('skills', i)} className={cn('rounded-full px-3.5 py-2 text-[13.5px] font-semibold transition-colors', isOn('skills', i) ? 'bg-blue text-white' : 'bg-soft text-faint line-through')}>
                    {s}
                  </motion.button>
                ))}
              </div>
            </>
          )}

          <Head icon={<GraduationCap />} title="Education" count={data.education.length} />
          {data.education.map((e, i) => (
            <ItemCard key={i} on={isOn('education', i)} onToggle={() => toggle('education', i)} problems={0} title={`${e.degree}${e.specialization ? ` — ${e.specialization}` : ''}`} sub={`${e.institution} · ${e.startYear ? `${e.startYear}–` : ''}${e.graduationYear}${e.score ? ` · ${e.score}` : ''}`} />
          ))}

          <Head icon={<Award />} title="Certifications" count={data.certifications.length} />
          {data.certifications.map((c, i) => (
            <ItemCard key={i} on={isOn('certifications', i)} onToggle={() => toggle('certifications', i)} problems={0} title={c.name} sub={`${c.issuer}${c.issueDate ? ` · ${c.issueDate.slice(0, 4)}` : ''}`} />
          ))}

          {hasLinks && (
            <>
              <Head icon={<Link2 />} title="Links" count={1} />
              <ItemCard on={linksOn} onToggle={() => setLinksOn((v) => !v)} problems={0} title="Links found in the resume" sub={[data.links.githubUrl, data.links.linkedinUrl, data.links.portfolioUrl].filter(Boolean).join(' · ')} />
            </>
          )}
          {data.summary && (
            <>
              <Head icon={<FileText />} title="Summary" count={1} />
              <ItemCard on={summaryOn} onToggle={() => setSummaryOn((v) => !v)} problems={0} title="Professional summary" sub={<span className="line-clamp-3">{data.summary}</span>} />
            </>
          )}
          <div className="mt-4 flex justify-center">
            <Badge tone="gray">{selected} of {total} selected</Badge>
          </div>
        </div>
      )}
    </Screen>
  );
}
