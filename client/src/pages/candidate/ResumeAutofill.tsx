/**
 * Resume auto-fill: shows what was found in the uploaded resume, word for word. Projects and
 * internships can be edited right here (title, dates, description, technologies…). The
 * candidate unticks anything wrong, fills in anything the resume did not contain, then saves.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { GraduationCap, FolderGit2, Briefcase, Award, Wrench, Link2, FileText, Check, Pencil, ChevronUp, AlertTriangle } from 'lucide-react';
import { Modal, useToast } from '../../components/ui/Overlay';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Feedback';
import { Input, Select, Textarea } from '../../components/ui/Field';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../lib/utils';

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

// ---------- validation (same rules as the server) ----------
const ym = (v?: string) => !v || /^\d{4}-\d{2}$/.test(v);
function projectErrors(p: Project): Record<string, string> {
  const e: Record<string, string> = {};
  if ((p.title || '').trim().length < 2) e.title = 'Add the project title';
  if ((p.description || '').trim().length < 20) e.description = 'Describe the project in at least 20 characters';
  if (!ym(p.startDate)) e.startDate = 'Use the month picker';
  if (!ym(p.endDate)) e.endDate = 'Use the month picker';
  if (p.startDate && p.endDate && p.startDate > p.endDate) e.endDate = 'End must be after start';
  return e;
}
function internshipErrors(i: Internship): Record<string, string> {
  const e: Record<string, string> = {};
  if ((i.role || '').trim().length < 2) e.role = 'Add your role';
  if ((i.organization || '').trim().length < 2) e.organization = 'Add the company / organization';
  if (!i.startDate || !/^\d{4}-\d{2}$/.test(i.startDate)) e.startDate = 'Start month is required';
  if (!ym(i.endDate)) e.endDate = 'Use the month picker';
  if (i.startDate && i.endDate && i.startDate > i.endDate) e.endDate = 'End must be after start';
  return e;
}

const techText = (t: string[]) => t.join(', ');
const parseTech = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 30);

function Tick({ on }: { on: boolean }) {
  return <span className={cn('mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white')}>{on && <Check className="size-3" />}</span>;
}

function Row({ checked, onToggle, title, sub }: { checked: boolean; onToggle: () => void; title: ReactNode; sub?: ReactNode }) {
  return (
    <button type="button" onClick={onToggle} className={cn('flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors', checked ? 'border-brand-200 bg-brand-50/50' : 'border-line bg-white opacity-70')}>
      <Tick on={checked} />
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-ink">{title}</span>
        {sub && <span className="block text-[12.5px] text-muted">{sub}</span>}
      </span>
    </button>
  );
}

/** An item card that can be ticked and opened for editing. */
function EditableCard({ checked, onToggle, open, onOpen, title, sub, problems, children }: { checked: boolean; onToggle: () => void; open: boolean; onOpen: () => void; title: ReactNode; sub?: ReactNode; problems: number; children: ReactNode }) {
  return (
    <div className={cn('rounded-lg border transition-colors', checked ? (problems ? 'border-[#e3b341] bg-[#fffaf0]' : 'border-brand-200 bg-brand-50/50') : 'border-line bg-white opacity-70')}>
      <div className="flex items-start gap-3 px-3 py-2.5">
        <button type="button" onClick={onToggle} aria-label={checked ? 'Untick' : 'Tick'} className="mt-0.5">
          <Tick on={checked} />
        </button>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className="block text-[14px] font-medium text-ink">{title}</span>
          {sub && <span className="block text-[12.5px] text-muted">{sub}</span>}
          {checked && problems > 0 && (
            <span className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-[#9a6b00]">
              <AlertTriangle className="size-3.5" /> {problems === 1 ? '1 detail missing' : `${problems} details missing`} — click to fill in
            </span>
          )}
        </button>
        <button type="button" onClick={onOpen} className="flex items-center gap-1 rounded-md px-2 py-1 text-[12.5px] font-medium text-brand-700 hover:bg-white">
          {open ? <ChevronUp className="size-3.5" /> : <Pencil className="size-3.5" />} {open ? 'Close' : 'Edit'}
        </button>
      </div>
      {open && <div className="space-y-3 border-t border-line/70 px-3 pb-3 pt-3">{children}</div>}
    </div>
  );
}

function Group({ icon, title, count, children, note }: { icon: ReactNode; title: string; count: number; children: ReactNode; note?: string }) {
  if (!count) return null;
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-2 text-[14px] font-semibold text-ink [&_svg]:size-4 [&_svg]:text-brand-700">
        {icon} {title} <span className="font-normal text-muted">({count})</span>
      </h3>
      {note && <p className="mb-2 text-[12.5px] text-muted">{note}</p>}
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function ResumeAutofillModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<Suggestions | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // Unticked items, by section and index.
  const [off, setOff] = useState<Record<string, Set<number>>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [linksOn, setLinksOn] = useState(true);
  const [summaryOn, setSummaryOn] = useState(true);

  useEffect(() => {
    if (!open) return;
    setData(null);
    setError('');
    setOff({});
    setEditing(null);
    setLinksOn(true);
    setSummaryOn(true);
    api
      .get<{ suggestions: Suggestions }>('/candidate/resume/autofill')
      .then((r) => setData(r.suggestions))
      .catch((e) => setError((e as ApiError).message));
  }, [open]);

  const isOn = (s: Section, i: number) => !off[s]?.has(i);
  const toggle = (s: Section, i: number) =>
    setOff((o) => {
      const set = new Set(o[s] || []);
      set.has(i) ? set.delete(i) : set.add(i);
      return { ...o, [s]: set };
    });
  const pick = <T,>(s: Section, list: T[]) => list.filter((_, i) => isOn(s, i));
  const setProject = (i: number, patch: Partial<Project>) => setData((d) => (d ? { ...d, projects: d.projects.map((p, j) => (j === i ? { ...p, ...patch } : p)) } : d));
  const setIntern = (i: number, patch: Partial<Internship>) => setData((d) => (d ? { ...d, internships: d.internships.map((p, j) => (j === i ? { ...p, ...patch } : p)) } : d));

  const hasLinks = !!data && Object.values(data.links).some(Boolean);
  const total = data ? data.skills.length + data.education.length + data.projects.length + data.internships.length + data.certifications.length + (hasLinks ? 1 : 0) + (data.summary ? 1 : 0) : 0;

  const save = async () => {
    if (!data) return;
    // Every ticked project / internship must be complete; open the first one that is not.
    const badP = data.projects.findIndex((p, i) => isOn('projects', i) && Object.keys(projectErrors(p)).length);
    const badI = data.internships.findIndex((x, i) => isOn('internships', i) && Object.keys(internshipErrors(x)).length);
    if (badP >= 0 || badI >= 0) {
      setEditing(badP >= 0 ? `p${badP}` : `i${badI}`);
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
      if (r.total) toast.success(`Added ${r.total} item${r.total === 1 ? '' : 's'} to your profile`, r.skipped.length ? `${r.skipped.length} skipped: ${r.skipped.slice(0, 2).map((s) => `${s.label} (${s.reason})`).join(', ')}.` : 'You can still edit everything from your profile pages.');
      else toast.info('Nothing was added', r.skipped.length ? `Skipped: ${r.skipped[0].label} (${r.skipped[0].reason})` : 'Everything was already in your profile.');
      onSaved();
      onClose();
    } catch (e) {
      toast.error('Could not save', (e as ApiError).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Auto-fill profile from resume"
      description="Everything below is copied from your resume as written. Click Edit to change any project or internship, untick anything wrong, then save."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!data || !total}>
            Save selected
          </Button>
        </>
      }
    >
      {error ? (
        <p className="rounded-lg bg-miss-50 px-4 py-3 text-[14px] text-miss-600">{error}</p>
      ) : !data ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : !total ? (
        <p className="py-8 text-center text-[14px] text-muted">Everything we found in your resume is already in your profile.</p>
      ) : (
        <div className="max-h-[62vh] space-y-5 overflow-y-auto pr-1 scrollbar-thin">
          <Group icon={<FolderGit2 />} title="Projects" count={data.projects.length} note="Description and bullet points are kept exactly as in your resume.">
            {data.projects.map((p, i) => {
              const errs = projectErrors(p);
              const key = `p${i}`;
              return (
                <EditableCard
                  key={key}
                  checked={isOn('projects', i)}
                  onToggle={() => toggle('projects', i)}
                  open={editing === key}
                  onOpen={() => setEditing(editing === key ? null : key)}
                  problems={Object.keys(errs).length}
                  title={p.title || 'Untitled project'}
                  sub={
                    <>
                      {[p.startDate && `${p.startDate} – ${p.endDate || 'Present'}`, p.technologies.length ? p.technologies.join(', ') : null].filter(Boolean).join(' · ')}
                      {p.description && <span className="mt-0.5 block whitespace-pre-line line-clamp-2">{p.description}</span>}
                    </>
                  }
                >
                  <Input label="Project title" required value={p.title} onChange={(e) => setProject(i, { title: e.target.value })} error={errs.title} maxLength={120} />
                  <Textarea label="Description" required rows={5} value={p.description} onChange={(e) => setProject(i, { description: e.target.value })} error={errs.description} maxLength={3000} />
                  <Input label="Technologies" hint="Separate with commas" value={techText(p.technologies)} onChange={(e) => setProject(i, { technologies: parseTech(e.target.value) })} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Start month" type="month" value={p.startDate || ''} onChange={(e) => setProject(i, { startDate: e.target.value })} error={errs.startDate} />
                    <Input label="End month" type="month" value={p.endDate || ''} onChange={(e) => setProject(i, { endDate: e.target.value })} error={errs.endDate} hint="Leave empty if ongoing" />
                    <Input label="GitHub link" type="url" value={p.githubUrl || ''} onChange={(e) => setProject(i, { githubUrl: e.target.value })} placeholder="https://github.com/…" />
                    <Input label="Live / demo link" type="url" value={p.liveUrl || ''} onChange={(e) => setProject(i, { liveUrl: e.target.value })} placeholder="https://…" />
                  </div>
                </EditableCard>
              );
            })}
          </Group>

          <Group icon={<Briefcase />} title="Internships & experience" count={data.internships.length} note="Responsibilities are kept exactly as in your resume.">
            {data.internships.map((x, i) => {
              const errs = internshipErrors(x);
              const key = `i${i}`;
              return (
                <EditableCard
                  key={key}
                  checked={isOn('internships', i)}
                  onToggle={() => toggle('internships', i)}
                  open={editing === key}
                  onOpen={() => setEditing(editing === key ? null : key)}
                  problems={Object.keys(errs).length}
                  title={`${x.role || 'Role?'} at ${x.organization || 'Company?'}`}
                  sub={
                    <>
                      {[x.startDate ? `${x.startDate} – ${x.endDate || 'Present'}` : 'Start month not in resume', x.technologies.length ? x.technologies.join(', ') : null].filter(Boolean).join(' · ')}
                      {x.responsibilities && <span className="mt-0.5 block whitespace-pre-line line-clamp-2">{x.responsibilities}</span>}
                    </>
                  }
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Role" required value={x.role} onChange={(e) => setIntern(i, { role: e.target.value })} error={errs.role} maxLength={120} />
                    <Input label="Company / organization" required value={x.organization} onChange={(e) => setIntern(i, { organization: e.target.value })} error={errs.organization} maxLength={120} />
                    <Input label="Start month" type="month" required value={x.startDate || ''} onChange={(e) => setIntern(i, { startDate: e.target.value })} error={errs.startDate} />
                    <Input label="End month" type="month" value={x.endDate || ''} onChange={(e) => setIntern(i, { endDate: e.target.value })} error={errs.endDate} hint="Leave empty if ongoing" />
                  </div>
                  <Select
                    label="Type"
                    value={x.kind}
                    onChange={(e) => setIntern(i, { kind: e.target.value })}
                    options={[
                      { value: 'internship', label: 'Internship' },
                      { value: 'full-time', label: 'Full-time job' },
                      { value: 'part-time', label: 'Part-time job' },
                      { value: 'freelance', label: 'Freelance' },
                    ]}
                  />
                  <Textarea label="Responsibilities" rows={5} value={x.responsibilities || ''} onChange={(e) => setIntern(i, { responsibilities: e.target.value })} maxLength={3000} />
                  <Input label="Technologies" hint="Separate with commas" value={techText(x.technologies)} onChange={(e) => setIntern(i, { technologies: parseTech(e.target.value) })} />
                </EditableCard>
              );
            })}
          </Group>

          {data.skills.length > 0 && (
            <section>
              <h3 className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Wrench className="size-4 text-brand-700" /> Skills <span className="font-normal text-muted">({data.skills.length})</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {data.skills.map((s, i) => (
                  <button key={s} type="button" onClick={() => toggle('skills', i)} className={cn('rounded-md px-2.5 py-1 text-[13px] ring-1 ring-inset', isOn('skills', i) ? 'bg-brand-50 font-medium text-brand-800 ring-brand-200' : 'bg-white text-muted line-through ring-line')}>
                    {s}
                  </button>
                ))}
              </div>
            </section>
          )}
          <Group icon={<GraduationCap />} title="Education" count={data.education.length}>
            {data.education.map((e, i) => (
              <Row key={i} checked={isOn('education', i)} onToggle={() => toggle('education', i)} title={`${e.degree}${e.specialization ? ` — ${e.specialization}` : ''}`} sub={`${e.institution} · ${e.startYear ? `${e.startYear}–` : ''}${e.graduationYear}${e.score ? ` · ${e.score}` : ''}`} />
            ))}
          </Group>
          <Group icon={<Award />} title="Certifications" count={data.certifications.length}>
            {data.certifications.map((c, i) => (
              <Row key={i} checked={isOn('certifications', i)} onToggle={() => toggle('certifications', i)} title={c.name} sub={`${c.issuer}${c.issueDate ? ` · ${c.issueDate.slice(0, 4)}` : ''}`} />
            ))}
          </Group>
          {hasLinks && (
            <Group icon={<Link2 />} title="Links" count={1}>
              <Row checked={linksOn} onToggle={() => setLinksOn((v) => !v)} title="Add links found in the resume" sub={[data.links.githubUrl, data.links.linkedinUrl, data.links.portfolioUrl].filter(Boolean).join(' · ')} />
            </Group>
          )}
          {data.summary && (
            <Group icon={<FileText />} title="Professional summary" count={1}>
              <Row checked={summaryOn} onToggle={() => setSummaryOn((v) => !v)} title="Use the summary from the resume" sub={data.summary.slice(0, 200)} />
            </Group>
          )}
        </div>
      )}
    </Modal>
  );
}
