import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, ListChecks, Plus, UploadCloud, ClipboardPaste, Sparkles, Trash2, Users, RefreshCw, Target, GraduationCap, Briefcase, MapPin, Award, Wrench, Tag, Loader2, CheckCircle2, ChevronRight, Save } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { emitRefresh, useNav, useRefreshOn, type Params } from '../../lib/nav';
import { cn, fmtDate, timeAgo } from '../../lib/utils';
import { haptic } from '../../lib/env';
import type { AnalysisRecord, JDAnalysis, Priority, Requirement } from '../../lib/types';
import { Badge, Button, Card, Empty, ErrorBox, Reveal, Section, Skeleton, SkeletonList } from '../../ui/core';
import { Chips, FilePick, Input, Segmented, Textarea } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useConfirm, useToast } from '../../ui/Sheet';
import { Fab } from '../candidate/Collections';

interface JdRow {
  id: string;
  title: string;
  source: string;
  fileName?: string;
  status: string;
  createdAt: string;
  shortlists?: number;
  requirementCount?: number;
}
export interface ShortlistRow {
  id: string;
  name: string;
  jdId: string;
  jdTitle: string;
  totalScreened: number;
  eligibleCount: number;
  returned: number;
  inProgress: number;
  createdAt: string;
}

export function JobsTab() {
  const nav = useNav();
  const [seg, setSeg] = useState<'jds' | 'shortlists'>('jds');
  const jds = useApi<{ jds: JdRow[] }>('/recruiter/jds');
  const sls = useApi<{ shortlists: ShortlistRow[] }>('/recruiter/shortlists');
  const reload = () => Promise.all([jds.reload(), sls.reload()]);
  useRefreshOn(['jds', 'shortlists'], reload);
  return (
    <div className="relative h-full">
      <Screen title="Jobs" large tabbar back={false} onRefresh={reload}>
        <Segmented
          className="mb-4 mt-3"
          value={seg}
          onChange={setSeg}
          options={[
            { value: 'jds', label: `Job descriptions${jds.data ? ` (${jds.data.jds.length})` : ''}` },
            { value: 'shortlists', label: `Shortlists${sls.data ? ` (${sls.data.shortlists.length})` : ''}` },
          ]}
        />
        <AnimatePresence mode="wait">
          {seg === 'jds' ? (
            <motion.div key="jds" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}>
              {jds.error && <ErrorBox message={jds.error} onRetry={jds.reload} />}
              {jds.loading && !jds.data ? (
                <SkeletonList />
              ) : !jds.data?.jds.length ? (
                <Empty icon={<FileText />} title="No jobs yet" text="Upload or paste a job description. Hiremind turns it into clear requirements and finds candidates with real evidence." action={<Button icon={<Plus />} onClick={() => nav.push('jdNew')}>New job</Button>} />
              ) : (
                <div className="space-y-3">
                  {jds.data.jds.map((j, i) => (
                    <Reveal key={j.id} i={i}>
                      <Card onClick={() => nav.push('jdDetail', { id: j.id })}>
                        <div className="flex items-start gap-3">
                          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue">{j.source === 'upload' ? <FileText className="size-6" /> : <ClipboardPaste className="size-6" />}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[16px] font-bold leading-snug text-ink">{j.title}</p>
                            <p className="mt-0.5 truncate text-[12.5px] text-muted">{j.fileName || 'Pasted text'} · {timeAgo(j.createdAt)}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <Badge tone={j.status === 'analyzed' ? 'good' : 'warn'} className="capitalize">{j.status === 'analyzed' ? 'Analyzed' : j.status}</Badge>
                          {!!j.requirementCount && <Badge tone="blue">{j.requirementCount} requirements</Badge>}
                          {!!j.shortlists && <Badge tone="violet">{j.shortlists} shortlist{j.shortlists === 1 ? '' : 's'}</Badge>}
                        </div>
                      </Card>
                    </Reveal>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key="sl" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
              {sls.error && <ErrorBox message={sls.error} onRetry={sls.reload} />}
              {sls.loading && !sls.data ? (
                <SkeletonList />
              ) : !sls.data?.shortlists.length ? (
                <Empty icon={<ListChecks />} title="No shortlists yet" text="Open a job description and tap “Find matching candidates”." />
              ) : (
                <div className="space-y-3">
                  {sls.data.shortlists.map((s, i) => (
                    <Reveal key={s.id} i={i}>
                      <ShortlistCard s={s} onClick={() => nav.push('shortlist', { id: s.id })} />
                    </Reveal>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </Screen>
      <Fab raised onClick={() => nav.push('jdNew')} label="New job" />
    </div>
  );
}

export function ShortlistCard({ s, onClick }: { s: ShortlistRow; onClick: () => void }) {
  const pct = s.totalScreened ? Math.round((s.eligibleCount / s.totalScreened) * 100) : 0;
  return (
    <Card onClick={onClick}>
      <div className="flex items-center gap-3">
        <span className="grad-brand flex size-12 shrink-0 items-center justify-center rounded-2xl text-white">
          <ListChecks className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold text-ink">{s.jdTitle}</p>
          <p className="truncate text-[12.5px] text-muted">{s.name} · {timeAgo(s.createdAt)}</p>
        </div>
        <ChevronRight className="size-5 text-faint" />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          { v: s.totalScreened, l: 'Screened' },
          { v: s.eligibleCount, l: 'Eligible' },
          { v: s.inProgress, l: 'In pipeline' },
        ].map((x) => (
          <div key={x.l} className="rounded-2xl bg-soft py-2">
            <p className="text-[17px] font-bold text-ink">{x.v}</p>
            <p className="text-[11px] font-medium text-muted">{x.l}</p>
          </div>
        ))}
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-soft">
        <motion.div className="grad-brand h-full" initial={{ width: 0 }} whileInView={{ width: `${Math.max(3, pct)}%` }} viewport={{ once: true }} transition={{ duration: 0.8 }} />
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- New JD
export function JdNew() {
  const nav = useNav();
  const toast = useToast();
  const [mode, setMode] = useState<'paste' | 'upload'>('paste');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<'' | 'saving' | 'analyzing'>('');

  const submit = async () => {
    const e: Record<string, string> = {};
    if (mode === 'paste') {
      if (title.trim().length < 2) e.title = 'Give this job a title';
      if (text.trim().length < 50) e.text = 'Paste the full job description (at least 50 characters)';
    } else if (!file) e.file = 'Choose a PDF, DOCX or TXT file';
    setErrors(e);
    if (Object.keys(e).length) return haptic('warning');
    setStage('saving');
    try {
      const r = mode === 'paste' ? await api.post<{ jd: { id: string } }>('/recruiter/jds/text', { title: title.trim(), text: text.trim() }) : await api.upload<{ jd: { id: string } }>('/recruiter/jds/upload', file!, title.trim() ? { title: title.trim() } : {});
      setStage('analyzing');
      try {
        await api.post(`/recruiter/jds/${r.jd.id}/analyze`);
        toast.success('Job analyzed', 'Review the requirements, then find candidates.');
      } catch (err) {
        toast.error('Saved, but analysis failed', errMsg(err));
      }
      emitRefresh('jds');
      nav.replace('jdDetail', { id: r.jd.id });
    } catch (err) {
      setErrors({ form: errMsg(err) });
      toast.error('Could not save', errMsg(err));
      setStage('');
    }
  };

  return (
    <Screen title="New job" large footer={<Button block size="lg" loading={!!stage} icon={<Sparkles />} onClick={submit}>{stage === 'saving' ? 'Saving…' : stage === 'analyzing' ? 'Analyzing requirements…' : 'Save & analyze'}</Button>}>
      <Segmented
        className="mb-5 mt-3"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'paste', label: 'Paste text' },
          { value: 'upload', label: 'Upload file' },
        ]}
      />
      <AnimatePresence mode="wait">
        {mode === 'paste' ? (
          <motion.div key="p" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Input label="Job title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="e.g. Full Stack Developer (Fresher)" />
            <Textarea label="Job description" rows={12} value={text} onChange={(e) => setText(e.target.value)} error={errors.text} placeholder="Paste the complete JD: responsibilities, required skills, education, location…" hint={`${text.trim().length} characters`} />
          </motion.div>
        ) : (
          <motion.div key="u" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <FilePick accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onPick={(f) => setFile(f)}>
              <motion.div whileTap={{ scale: 0.98 }} className={cn('mb-4 flex flex-col items-center rounded-[28px] border-2 border-dashed px-6 py-10 text-center', file ? 'border-good/50 bg-good-50/50' : errors.file ? 'border-bad/50' : 'border-blue/40 bg-blue-50/40')}>
                <span className={cn('floaty mb-4 flex size-16 items-center justify-center rounded-[22px] text-white shadow-[var(--shadow-float)]', file ? 'bg-good' : 'grad-brand')}>{file ? <CheckCircle2 className="size-7" /> : <UploadCloud className="size-7" />}</span>
                <p className="text-[16px] font-bold text-ink">{file ? file.name : 'Choose a JD file'}</p>
                <p className="mt-1 text-[13px] text-muted">{file ? `${(file.size / 1024).toFixed(0)} KB · tap to change` : 'PDF, DOCX or TXT · up to 8 MB'}</p>
              </motion.div>
            </FilePick>
            {errors.file && <p className="-mt-2 mb-3 text-[12.5px] font-medium text-bad">{errors.file}</p>}
            <Input label="Job title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Defaults to the file name" />
          </motion.div>
        )}
      </AnimatePresence>
      {errors.form && <div className="rounded-2xl bg-bad-50 px-4 py-3 text-[14px] font-medium text-bad">{errors.form}</div>}
      <div className="mt-2 flex gap-2.5 rounded-2xl bg-soft p-3.5 text-[13px] leading-snug text-body">
        <Sparkles className="size-5 shrink-0 text-violet" />
        Hiremind's rule-based engine reads the JD and lists every requirement as must-have, preferred or optional. You can adjust them before matching.
      </div>
    </Screen>
  );
}

// ---------------------------------------------------------------- JD detail
interface JdDetail {
  jd: JdRow & { text: string };
  analysis: AnalysisRecord | null;
  shortlists: { id: string; name: string; totalScreened: number; eligibleCount: number; createdAt: string }[];
}
const CAT_ICON: Record<string, React.ReactNode> = { skill: <Wrench />, education: <GraduationCap />, experience: <Briefcase />, location: <MapPin />, certification: <Award />, employment: <Tag />, other: <Target /> };
const PRIO: { value: Priority; label: string; tone: 'bad' | 'blue' | 'gray' }[] = [
  { value: 'mandatory', label: 'Must have', tone: 'bad' },
  { value: 'preferred', label: 'Preferred', tone: 'blue' },
  { value: 'optional', label: 'Optional', tone: 'gray' },
];

export function JdDetailScreen({ params }: { params: Params }) {
  const nav = useNav();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<JdDetail>(`/recruiter/jds/${params.id}`, [params.id]);
  const [draft, setDraft] = useState<JDAnalysis | null>(null);
  const [editReq, setEditReq] = useState<Requirement | null>(null);
  const [busy, setBusy] = useState<'' | 'analyze' | 'save' | 'match'>('');
  const [showText, setShowText] = useState(false);
  const a = draft || data?.analysis?.data || null;
  const dirty = !!draft;

  const analyze = async () => {
    setBusy('analyze');
    try {
      await api.post(`/recruiter/jds/${params.id}/analyze`);
      setDraft(null);
      await reload();
      emitRefresh('jds');
      toast.success('Requirements extracted');
    } catch (e) {
      toast.error('Analysis failed', errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const save = async () => {
    if (!draft) return;
    setBusy('save');
    try {
      await api.put(`/recruiter/jds/${params.id}/analysis`, { analysis: draft });
      setDraft(null);
      await reload();
      toast.success('Requirements saved');
    } catch (e) {
      toast.error('Could not save', errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const match = async () => {
    if (dirty) await save();
    setBusy('match');
    try {
      const r = await api.post<{ shortlistId: string; eligibleCount: number; totalScreened: number; returned: number }>(`/recruiter/jds/${params.id}/match`);
      haptic('success');
      toast.success(`${r.returned} eligible candidate${r.returned === 1 ? '' : 's'} found`, `${r.totalScreened} profiles screened.`);
      emitRefresh('shortlists');
      emitRefresh('jds');
      nav.push('shortlist', { id: r.shortlistId });
    } catch (e) {
      toast.error('Matching failed', errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const remove = async () => {
    if (!(await confirm({ title: 'Delete this job?', text: 'Its analysis and shortlists are deleted too.', confirm: 'Delete', danger: true }))) return;
    try {
      await api.del(`/recruiter/jds/${params.id}`);
      emitRefresh('jds');
      emitRefresh('shortlists');
      toast.success('Job deleted');
      nav.pop();
    } catch (e) {
      toast.error('Could not delete', errMsg(e));
    }
  };
  const updateReq = (r: Requirement | null, id: string) => {
    if (!a) return;
    const reqs = r ? a.requirements.map((x) => (x.id === id ? r : x)) : a.requirements.filter((x) => x.id !== id);
    setDraft({ ...a, requirements: reqs });
    setEditReq(null);
  };

  if (loading && !data)
    return (
      <Screen title="Job">
        <div className="space-y-3 pt-3">
          <Skeleton className="h-36 rounded-[26px]" />
          <Skeleton className="h-60" />
        </div>
      </Screen>
    );
  if (error || !data)
    return (
      <Screen title="Job">
        <div className="pt-4"><ErrorBox message={error || 'Not found'} onRetry={reload} /></div>
      </Screen>
    );

  return (
    <Screen
      title={data.jd.title}
      onRefresh={reload}
      right={
        <button aria-label="Delete job" onClick={remove} className="tap mr-1 flex size-10 items-center justify-center text-bad">
          <Trash2 className="size-5" />
        </button>
      }
      footer={
        a ? (
          <div className="flex gap-2">
            {dirty && (
              <Button variant="secondary" loading={busy === 'save'} icon={<Save />} onClick={save}>
                Save
              </Button>
            )}
            <Button block size="lg" loading={busy === 'match'} icon={<Users />} onClick={match}>
              Find matching candidates
            </Button>
          </div>
        ) : (
          <Button block size="lg" loading={busy === 'analyze'} icon={<Sparkles />} onClick={analyze}>
            Analyze requirements
          </Button>
        )
      }
    >
      <Reveal>
        <div className="relative mt-2 overflow-hidden rounded-[26px] bg-navy p-5 text-white">
          <div className="absolute -right-12 -top-10 size-44 rounded-full bg-gradient-to-br from-blue to-violet opacity-60 blur-2xl" />
          <div className="relative">
            <Badge className="!bg-white/15 !text-white">{data.analysis ? 'Analyzed' : 'Not analyzed yet'}</Badge>
            <h1 className="mt-3 text-[22px] font-bold leading-tight">{a?.jobTitle || data.jd.title}</h1>
            <p className="mt-1 text-[13px] text-white/70">{data.jd.fileName || 'Pasted text'} · {fmtDate(data.jd.createdAt)}</p>
            {a && (
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {PRIO.map((p) => (
                  <div key={p.value} className="rounded-2xl bg-white/10 py-2">
                    <p className="text-[19px] font-bold">{a.requirements.filter((r) => r.priority === p.value).length}</p>
                    <p className="text-[11px] text-white/70">{p.label}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Reveal>

      {data.analysis?.warnings?.length ? (
        <div className="mt-3 rounded-2xl bg-warn-50 p-3.5 text-[13px] text-warn">{data.analysis.warnings.join(' ')}</div>
      ) : null}

      {a ? (
        <>
          {a.summary && (
            <Section title="Summary">
              <Card>
                <p className="text-[14.5px] leading-relaxed text-body">{a.summary}</p>
                {a.employmentType.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {a.employmentType.map((t) => <Badge key={t} tone="violet">{t}</Badge>)}
                  </div>
                )}
              </Card>
            </Section>
          )}
          <Section
            title="Requirements"
            action={
              <button onClick={analyze} disabled={!!busy} className="tap flex items-center gap-1 text-[13.5px] font-semibold text-blue">
                {busy === 'analyze' ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Re-analyze
              </button>
            }
          >
            <p className="-mt-1 mb-3 text-[12.5px] text-muted">Tap a requirement to change its priority or remove it. Must-haves decide who is eligible.</p>
            {PRIO.map((p) => {
              const list = a.requirements.filter((r) => r.priority === p.value);
              if (!list.length) return null;
              return (
                <div key={p.value} className="mb-4">
                  <p className="mb-2 flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-faint">
                    <span className={cn('size-2 rounded-full', p.value === 'mandatory' ? 'bg-bad' : p.value === 'preferred' ? 'bg-blue' : 'bg-faint')} /> {p.label} ({list.length})
                  </p>
                  <div className="space-y-2">
                    {list.map((r, i) => (
                      <Reveal key={r.id} i={i}>
                        <button onClick={() => setEditReq(r)} className="tap flex w-full items-center gap-3 rounded-2xl border border-line/70 bg-white p-3 text-left shadow-sm">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-soft text-body [&_svg]:size-[18px]">{CAT_ICON[r.category] || <Target />}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[14.5px] font-semibold leading-snug text-ink">{r.label}</span>
                            {r.source && <span className="mt-0.5 line-clamp-1 block text-[12px] italic text-muted">“{r.source}”</span>}
                          </span>
                          <span className="text-[11.5px] font-semibold capitalize text-muted">{r.category}</span>
                        </button>
                      </Reveal>
                    ))}
                  </div>
                </div>
              );
            })}
          </Section>
          {a.responsibilities.length > 0 && (
            <Section title="Responsibilities">
              <Card>
                <ul className="space-y-1.5">
                  {a.responsibilities.map((x, i) => (
                    <li key={i} className="flex gap-2 text-[14px] leading-snug text-body">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-blue" />
                      {x}
                    </li>
                  ))}
                </ul>
              </Card>
            </Section>
          )}
        </>
      ) : (
        <Empty icon={<Sparkles />} title="Not analyzed yet" text="Analyze the JD to extract must-have and preferred requirements." />
      )}

      {data.shortlists.length > 0 && (
        <Section title="Shortlists from this job">
          <div className="space-y-2.5">
            {data.shortlists.map((s) => (
              <Card key={s.id} onClick={() => nav.push('shortlist', { id: s.id })} className="flex items-center gap-3">
                <ListChecks className="size-6 text-violet" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-ink">{s.name}</p>
                  <p className="text-[12.5px] text-muted">
                    {s.eligibleCount} eligible of {s.totalScreened} · {timeAgo(s.createdAt)}
                  </p>
                </div>
                <ChevronRight className="size-5 text-faint" />
              </Card>
            ))}
          </div>
        </Section>
      )}

      <Section title="Original text">
        <Card>
          <button onClick={() => setShowText((s) => !s)} className="text-[14px] font-semibold text-blue">
            {showText ? 'Hide' : 'Show'} job description
          </button>
          {showText && <p data-selectable className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-body">{data.jd.text}</p>}
        </Card>
      </Section>

      <Sheet open={!!editReq} onClose={() => setEditReq(null)} title="Requirement" subtitle={editReq?.label}>
        {editReq && (
          <ReqEditor
            r={editReq}
            onSave={(r) => updateReq(r, editReq.id)}
            onDelete={() => updateReq(null, editReq.id)}
          />
        )}
      </Sheet>
    </Screen>
  );
}

function ReqEditor({ r, onSave, onDelete }: { r: Requirement; onSave: (r: Requirement) => void; onDelete: () => void }) {
  const [v, setV] = useState(r);
  return (
    <div>
      <Input label="Label" value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} />
      <Chips label="Priority" multi={false} value={[v.priority]} onChange={(x) => x[0] && setV({ ...v, priority: x[0] as Priority })} options={PRIO.map((p) => ({ value: p.value, label: p.label }))} />
      {v.source && <p className="mb-4 rounded-2xl bg-soft p-3 text-[13px] italic text-muted">From the JD: “{v.source}”</p>}
      <div className="flex gap-2">
        <Button variant="danger" className="!px-4" icon={<Trash2 />} onClick={onDelete}>
          Remove
        </Button>
        <Button block onClick={() => onSave(v)}>
          Apply
        </Button>
      </div>
      <p className="mt-3 text-center text-[12px] text-faint">Changes are saved when you tap Save or run matching.</p>
    </div>
  );
}
