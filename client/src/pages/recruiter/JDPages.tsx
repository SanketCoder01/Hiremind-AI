import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { FileUp, FileText, ClipboardPaste, Upload, ScanSearch, Sparkles, Trash2, Plus, Save, Play, AlertTriangle, Download, ListChecks, CheckCircle2, Pencil, X, Loader2, RotateCcw } from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, ErrorState, PageHeader, SkeletonCards, Skeleton } from '../../components/ui/Feedback';
import { Button, IconButton } from '../../components/ui/Button';
import { Input, Select, TagInput, Textarea } from '../../components/ui/Field';
import { Modal, useConfirm, useToast } from '../../components/ui/Overlay';
import { AnimatedList, PageTransition } from '../../components/fx';
import { EngineBadge, PriorityBadge } from '../../components/shared';
import { api, ApiError } from '../../lib/api';
import { useApi, useDocumentTitle, useMeta } from '../../lib/hooks';
import { cn, timeAgo } from '../../lib/utils';
import type { AnalysisRecord, JDAnalysis, LlmInfo, Priority, ReqCategory, Requirement } from '../../lib/types';

// ---------------- Upload ----------------
export function UploadJD() {
  useDocumentTitle('Upload job description');
  const nav = useNavigate();
  const toast = useToast();
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ id: string; title: string; fileName?: string; text: string } | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = (f?: File | null) => {
    if (!f) return;
    const ext = f.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'txt'].includes(ext || '')) return setErrors({ file: 'Upload a PDF, DOCX or TXT file' });
    if (f.size > 8 * 1024 * 1024) return setErrors({ file: 'File must be 8 MB or smaller' });
    setErrors({});
    setFile(f);
    setResult(null);
  };
  const upload = async () => {
    if (!file) return setErrors({ file: 'Choose a file first' });
    setUploading(true);
    setProgress(15);
    const tick = setInterval(() => setProgress((p) => Math.min(90, p + 12)), 250);
    try {
      const r = await api.upload<{ jd: { id: string; title: string; fileName: string; text: string } }>('/recruiter/jds/upload', file);
      setProgress(100);
      setResult(r.jd);
      toast.success('JD uploaded', 'Review the preview, then analyze it.');
    } catch (e) {
      setErrors({ file: (e as ApiError).message });
      setProgress(0);
    } finally {
      clearInterval(tick);
      setUploading(false);
    }
  };
  const savePaste = async () => {
    const er: Record<string, string> = {};
    if (title.trim().length < 2) er.title = 'Give this JD a title';
    if (text.trim().length < 50) er.text = 'Paste the full job description (at least 50 characters)';
    setErrors(er);
    if (Object.keys(er).length) return;
    setUploading(true);
    try {
      const r = await api.post<{ jd: { id: string; title: string; text: string } }>('/recruiter/jds/text', { title, text });
      setResult(r.jd);
      toast.success('JD saved');
    } catch (e) {
      setErrors({ text: (e as ApiError).message });
    } finally {
      setUploading(false);
    }
  };
  const analyze = async () => {
    if (!result) return;
    setAnalyzing(true);
    try {
      await api.post(`/recruiter/jds/${result.id}/analyze`);
      nav(`/recruiter/jds/${result.id}`);
    } catch (e) {
      toast.error('Analysis failed', (e as ApiError).message);
      setAnalyzing(false);
    }
  };

  return (
    <PageTransition>
      <PageHeader title="Upload job description" description="Use the JD you already have — no job posting required. We extract the text and the AI turns it into structured requirements." />
      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="p-6">
          <div className="mb-5 inline-flex rounded-xl bg-mist p-1">
            {(
              [
                ['file', 'Upload a file', <FileUp key="f" className="size-4" />],
                ['paste', 'Paste text', <ClipboardPaste key="p" className="size-4" />],
              ] as const
            ).map(([m, label, icon]) => (
              <button key={m} onClick={() => (setMode(m), setResult(null), setErrors({}))} className={cn('inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13.5px] font-medium', mode === m ? 'bg-white text-ink shadow-[var(--shadow-card)]' : 'text-muted')}>
                {icon}
                {label}
              </button>
            ))}
          </div>
          {mode === 'file' ? (
            <>
              <button
                type="button"
                onClick={() => input.current?.click()}
                onDragOver={(e) => (e.preventDefault(), setDrag(true))}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  pick(e.dataTransfer.files?.[0]);
                }}
                className={cn('flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-colors', drag ? 'border-brand-400 bg-brand-50' : 'border-line hover:border-brand-300 hover:bg-brand-50/40')}
              >
                <motion.span animate={drag ? { y: -4, scale: 1.05 } : { y: 0, scale: 1 }} className="flex size-14 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-[var(--shadow-card)]">
                  <Upload className="size-6" />
                </motion.span>
                <span className="mt-4 text-[16px] font-semibold text-ink">Drag a JD here or click to browse</span>
                <span className="mt-1 text-[13px] text-muted">PDF, DOCX or TXT · up to 8 MB</span>
              </button>
              <input ref={input} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              {errors.file && <p className="mt-3 text-[13px] text-miss-600">{errors.file}</p>}
              {file && (
                <div className="mt-4 rounded-xl border border-line p-4">
                  <div className="flex items-center gap-3">
                    <FileText className="size-6 text-brand-600" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink">{file.name}</p>
                      <p className="text-[12.5px] text-muted">
                        {(file.size / 1024).toFixed(0)} KB · {result ? 'Uploaded' : uploading ? 'Uploading…' : 'Ready to upload'}
                      </p>
                    </div>
                    {result ? <CheckCircle2 className="size-5 text-brand-600" /> : (
                      <IconButton label="Remove file" onClick={() => (setFile(null), setProgress(0))}>
                        <X className="size-4" />
                      </IconButton>
                    )}
                  </div>
                  {(uploading || progress > 0) && (
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-mist-2">
                      <motion.div className="h-full bg-brand-500" animate={{ width: `${progress}%` }} />
                    </div>
                  )}
                  {!result && (
                    <Button className="mt-4" loading={uploading} onClick={upload} icon={<Upload className="size-4" />}>
                      Upload and extract text
                    </Button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <Input label="JD title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} placeholder="e.g. Full Stack Developer (React + Node.js)" />
              <Textarea label="Job description text" rows={14} value={text} onChange={(e) => setText(e.target.value)} error={errors.text} placeholder="Paste the complete JD including requirements, nice-to-haves, location and experience…" />
              {!result && (
                <Button loading={uploading} onClick={savePaste} icon={<Save className="size-4" />}>
                  Save JD
                </Button>
              )}
            </div>
          )}
        </Card>
        <Card className="flex min-h-[420px] flex-col">
          <CardHeader title="Document preview" description={result ? result.fileName || result.title : 'Extracted text appears here after upload'} action={result ? <Badge tone="brand">Uploaded</Badge> : undefined} />
          {result ? (
            <>
              <pre className="scrollbar-thin max-h-[420px] flex-1 overflow-auto whitespace-pre-wrap px-5 py-4 font-sans text-[13.5px] leading-relaxed text-body">{result.text}</pre>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
                <p className="text-[13px] text-muted">{result.text.length.toLocaleString('en-IN')} characters extracted</p>
                <Button loading={analyzing} icon={<ScanSearch className="size-4" />} onClick={analyze}>
                  Analyze JD
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-[14px] text-muted">
              <div>
                <FileText className="mx-auto mb-3 size-8 text-line" />
                Nothing uploaded yet.
              </div>
            </div>
          )}
        </Card>
      </div>
      <AnimatePresence>{analyzing && <AnalyzingOverlay label="Analyzing the job description" steps={['Reading the document', 'Separating mandatory and preferred requirements', 'Normalizing skill names', 'Preparing requirements for your review']} />}</AnimatePresence>
    </PageTransition>
  );
}

export function AnalyzingOverlay({ label, steps }: { label: string; steps: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => Math.min(steps.length - 1, x + 1)), 900);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <motion.div className="fixed inset-0 z-[85] flex items-center justify-center bg-white/80 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status" aria-live="polite">
      <div className="w-[min(420px,90vw)] rounded-2xl border border-line bg-white p-7 shadow-[var(--shadow-lift)]">
        <div className="relative mx-auto size-20">
          <motion.span className="absolute inset-0 rounded-full border-2 border-brand-200" animate={{ scale: [1, 1.25, 1], opacity: [1, 0, 1] }} transition={{ duration: 1.8, repeat: Infinity }} />
          <motion.span className="absolute inset-2 rounded-full border-2 border-dashed border-brand-400" animate={{ rotate: 360 }} transition={{ duration: 6, ease: 'linear', repeat: Infinity }} />
          <span className="absolute inset-5 flex items-center justify-center rounded-full bg-brand-600 text-white">
            <Sparkles className="size-5" />
          </span>
        </div>
        <p className="mt-5 text-center text-[17px] font-semibold text-ink">{label}</p>
        <ul className="mt-4 space-y-2">
          {steps.map((s, k) => (
            <li key={s} className={cn('flex items-center gap-2 text-[13.5px] transition-colors', k <= i ? 'text-ink' : 'text-muted/60')}>
              {k < i ? <CheckCircle2 className="size-4 text-brand-600" /> : k === i ? <Loader2 className="size-4 animate-spin text-brand-600" /> : <span className="size-4 rounded-full border border-line" />}
              {s}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}

// ---------------- List ----------------
interface JdRow {
  id: string;
  title: string;
  source: string;
  fileName?: string;
  status: string;
  createdAt: string;
  engine?: string;
  shortlists?: number;
  requirementCount?: number;
}

export function JDList() {
  useDocumentTitle('AI JD analysis');
  const { data, loading, error, reload, setData } = useApi<{ jds: JdRow[] }>('/recruiter/jds');
  const confirm = useConfirm();
  const toast = useToast();
  const remove = async (j: JdRow) => {
    if (!(await confirm({ title: `Delete “${j.title}”?`, message: 'Its analysis, shortlists, interview records and the stored file will be deleted. Candidates are not notified.', confirmLabel: 'Delete JD', tone: 'danger' }))) return;
    try {
      await api.del(`/recruiter/jds/${j.id}`);
      setData((d) => (d ? { jds: d.jds.filter((x) => x.id !== j.id) } : d));
      toast.success('JD deleted');
    } catch (e) {
      toast.error('Could not delete', (e as ApiError).message);
    }
  };
  return (
    <PageTransition>
      <PageHeader title="AI JD analysis" description="Every JD you’ve uploaded, its extracted requirements and the shortlists generated from it." actions={<Button to="/recruiter/upload" icon={<Plus className="size-4" />}>Upload JD</Button>} />
      {loading && !data ? (
        <SkeletonCards count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.jds.length ? (
        <EmptyState icon={<FileText />} title="No job descriptions yet" description="Upload a PDF, DOCX or TXT JD, or paste the text." action={<Button to="/recruiter/upload">Upload JD</Button>} />
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[1.6fr_0.8fr_0.8fr_0.7fr_auto] gap-4 border-b border-line bg-mist/60 px-5 py-2.5 text-[12.5px] font-medium text-muted md:grid">
            <span>Job description</span>
            <span>Status</span>
            <span>Requirements</span>
            <span>Shortlists</span>
            <span className="w-9" />
          </div>
          <AnimatedList as="div" className="divide-y divide-line">
            {data.jds.map((j) => (
              <div key={j.id} className="grid items-center gap-2 px-5 py-4 md:grid-cols-[1.6fr_0.8fr_0.8fr_0.7fr_auto] md:gap-4">
                <Link to={`/recruiter/jds/${j.id}`} className="min-w-0">
                  <p className="truncate font-medium text-ink hover:text-brand-700">{j.title}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {j.source === 'upload' ? j.fileName : 'Pasted text'} · {timeAgo(j.createdAt)}
                  </p>
                </Link>
                <div>
                  <Badge tone={j.status === 'matched' ? 'brand' : j.status === 'analyzed' ? 'info' : 'neutral'}>{j.status === 'uploaded' ? 'Not analyzed' : j.status === 'analyzed' ? 'Analyzed' : 'Matched'}</Badge>
                </div>
                <span className="text-[13.5px] text-body">{j.requirementCount !== undefined ? `${j.requirementCount} extracted` : '—'}</span>
                <span className="text-[13.5px] text-body">{j.shortlists || 0}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="secondary" to={`/recruiter/jds/${j.id}`}>
                    Open
                  </Button>
                  <IconButton label="Delete JD" onClick={() => remove(j)}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </div>
            ))}
          </AnimatedList>
        </Card>
      )}
    </PageTransition>
  );
}

// ---------------- Detail / review / match ----------------
interface JdDetail {
  jd: JdRow & { text: string };
  analysis: AnalysisRecord | null;
  shortlists: { id: string; name: string; totalScreened: number; eligibleCount: number; createdAt: string }[];
  llm: LlmInfo;
}

const CAT_LABEL: Record<ReqCategory, string> = { skill: 'Skills', education: 'Education', experience: 'Experience', location: 'Location', certification: 'Certifications', employment: 'Employment type', other: 'Additional requirements' };
const CAT_ORDER: ReqCategory[] = ['skill', 'education', 'experience', 'location', 'certification', 'employment', 'other'];

export function JDDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<JdDetail>(`/recruiter/jds/${id}`, [id]);
  useDocumentTitle(data?.jd.title || 'JD analysis');
  const [draft, setDraft] = useState<JDAnalysis | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'' | 'analyze' | 'save' | 'match'>('');
  const [editReq, setEditReq] = useState<Requirement | null>(null);
  const [showText, setShowText] = useState(false);
  useEffect(() => {
    if (data?.analysis) {
      setDraft(data.analysis.data);
      setDirty(false);
    } else setDraft(null);
  }, [data]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-96" />
      </div>
    );
  if (!data) return null;

  const analyze = async () => {
    if (dirty && !(await confirm({ title: 'Re-run analysis?', message: 'Your unsaved edits will be replaced by a fresh extraction.', confirmLabel: 'Re-analyze' }))) return;
    setBusy('analyze');
    try {
      await api.post(`/recruiter/jds/${id}/analyze`);
      await reload();
      toast.success('Requirements extracted', 'Review and edit them before matching.');
    } catch (e) {
      toast.error('Analysis failed', (e as ApiError).message);
    } finally {
      setBusy('');
    }
  };
  const save = async () => {
    if (!draft) return false;
    setBusy('save');
    try {
      await api.put(`/recruiter/jds/${id}/analysis`, { analysis: draft });
      setDirty(false);
      toast.success('Requirements saved');
      return true;
    } catch (e) {
      toast.error('Could not save', (e as ApiError).message);
      return false;
    } finally {
      setBusy('');
    }
  };
  const match = async () => {
    if (dirty && !(await save())) return;
    const mand = draft?.requirements.filter((r) => r.priority === 'mandatory').length || 0;
    if (!(await confirm({ title: 'Run AI candidate matching?', message: `All visible candidates will be checked against ${draft?.requirements.length} requirements (${mand} mandatory). Only candidates meeting every mandatory requirement are ranked, up to 20.`, confirmLabel: 'Run matching' }))) return;
    setBusy('match');
    try {
      const r = await api.post<{ shortlistId: string; eligibleCount: number; totalScreened: number; returned: number }>(`/recruiter/jds/${id}/match`);
      toast.success(`${r.returned} eligible candidate${r.returned === 1 ? '' : 's'} found`, `${r.totalScreened} profiles screened.`);
      nav(`/recruiter/shortlists/${r.shortlistId}`);
    } catch (e) {
      toast.error('Matching failed', (e as ApiError).message);
      setBusy('');
    }
  };
  const update = (fn: (d: JDAnalysis) => JDAnalysis) => {
    setDraft((d) => (d ? fn(d) : d));
    setDirty(true);
  };
  const setPriority = (rid: string, p: Priority) => update((d) => ({ ...d, requirements: d.requirements.map((r) => (r.id === rid ? { ...r, priority: p } : r)) }));
  const removeReq = (rid: string) => update((d) => ({ ...d, requirements: d.requirements.filter((r) => r.id !== rid) }));
  const upsertReq = (req: Requirement) =>
    update((d) => ({ ...d, requirements: d.requirements.some((r) => r.id === req.id) ? d.requirements.map((r) => (r.id === req.id ? req : r)) : [...d.requirements, req] }));

  const a = data.analysis;
  return (
    <PageTransition>
      <PageHeader
        title={draft?.jobTitle || data.jd.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {data.jd.source === 'upload' ? data.jd.fileName : 'Pasted text'} · uploaded {timeAgo(data.jd.createdAt)}
            {a && <EngineBadge engine={a.engine} model={a.model} />}
            {a?.edited && <Badge tone="info">Edited by you</Badge>}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" icon={<FileText className="size-4" />} onClick={() => setShowText(true)}>
              View JD
            </Button>
            {data.jd.source === 'upload' && (
              <IconButton label="Download original file" onClick={() => api.download(`/recruiter/jds/${id}/file`, data.jd.fileName || 'jd')}>
                <Download className="size-4" />
              </IconButton>
            )}
            <Button variant={a ? 'secondary' : 'primary'} loading={busy === 'analyze'} icon={a ? <RotateCcw className="size-4" /> : <ScanSearch className="size-4" />} onClick={analyze}>
              {a ? 'Re-analyze' : 'Analyze JD'}
            </Button>
          </>
        }
      />
      {!a || !draft ? (
        <EmptyState
          icon={<ScanSearch />}
          title="This JD hasn’t been analyzed yet"
          description={data.llm.available ? `Requirements will be extracted with ${data.llm.provider} (${data.llm.model}).` : 'No LLM is configured on the server, so the rule-based engine will extract requirements. You can review and edit everything.'}
          action={
            <Button loading={busy === 'analyze'} onClick={analyze} icon={<ScanSearch className="size-4" />}>
              Analyze JD
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            {a.warnings.length > 0 && (
              <div className="flex gap-3 rounded-xl border border-[#f3e2c0] bg-claim-50 p-4 text-[13.5px] text-claim-600">
                <AlertTriangle className="size-4 shrink-0" />
                <ul>{a.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            )}
            <Card className="p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Job title" value={draft.jobTitle} onChange={(e) => update((d) => ({ ...d, jobTitle: e.target.value }))} />
                <TagInput label="Employment type" value={draft.employmentType} onChange={(v) => update((d) => ({ ...d, employmentType: v }))} suggestions={['Full-time', 'Part-time', 'Internship', 'Contract']} />
              </div>
              {draft.summary && <p className="mt-4 text-[14px] text-muted">{draft.summary}</p>}
            </Card>
            {CAT_ORDER.map((cat) => {
              const items = draft.requirements.filter((r) => r.category === cat);
              if (!items.length && cat !== 'skill') return null;
              return (
                <Card key={cat}>
                  <CardHeader
                    title={CAT_LABEL[cat]}
                    description={cat === 'other' ? 'Qualitative requirements are shown to you but not used for eligibility or scoring.' : undefined}
                    action={
                      <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setEditReq({ id: crypto.randomUUID(), category: cat, priority: 'mandatory', label: '', ...(cat === 'education' ? { minLevel: 'bachelor', fields: [] } : {}), ...(cat === 'experience' ? { minYears: 0 } : {}) })}>
                        Add
                      </Button>
                    }
                  />
                  <ul className="divide-y divide-line">
                    {items.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-medium text-ink">{r.label}</p>
                          {r.source && <p className="truncate text-[12px] text-muted">From JD: “{r.source}”</p>}
                        </div>
                        <div className="inline-flex rounded-lg bg-mist p-0.5" role="radiogroup" aria-label={`Priority of ${r.label}`}>
                          {(['mandatory', 'preferred', 'optional'] as Priority[]).map((p) => (
                            <button
                              key={p}
                              role="radio"
                              aria-checked={r.priority === p}
                              onClick={() => setPriority(r.id, p)}
                              className={cn('rounded-md px-2.5 py-1 text-[12px] font-medium capitalize', r.priority === p ? (p === 'mandatory' ? 'bg-ink text-white' : 'bg-white text-ink shadow-sm') : 'text-muted hover:text-ink')}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                        <IconButton label={`Edit ${r.label}`} onClick={() => setEditReq(r)}>
                          <Pencil className="size-3.5" />
                        </IconButton>
                        <IconButton label={`Remove ${r.label}`} onClick={() => removeReq(r.id)}>
                          <Trash2 className="size-3.5" />
                        </IconButton>
                      </li>
                    ))}
                    {!items.length && <li className="px-5 py-5 text-[14px] text-muted">No {CAT_LABEL[cat].toLowerCase()} extracted. Add them manually.</li>}
                  </ul>
                </Card>
              );
            })}
            {draft.responsibilities.length > 0 && (
              <Card>
                <CardHeader title="Responsibilities" />
                <ul className="list-disc space-y-1 py-4 pl-10 pr-5 text-[14px] text-body">
                  {draft.responsibilities.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
          <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
            <Card className="p-5">
              <h3 className="text-[15px] font-semibold">Requirement summary</h3>
              <dl className="mt-3 space-y-2 text-[14px]">
                {(['mandatory', 'preferred', 'optional'] as Priority[]).map((p) => (
                  <div key={p} className="flex items-center justify-between">
                    <dt>
                      <PriorityBadge p={p} />
                    </dt>
                    <dd className="font-medium text-ink">{draft.requirements.filter((r) => r.priority === p).length}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-[12.5px] text-muted">Mandatory requirements are a hard gate: a candidate missing any one is never ranked, however similar their profile looks.</p>
              <div className="mt-4 space-y-2">
                <Button className="w-full" variant="secondary" disabled={!dirty} loading={busy === 'save'} onClick={save} icon={<Save className="size-4" />}>
                  {dirty ? 'Save changes' : 'All changes saved'}
                </Button>
                <Button className="w-full" size="lg" loading={busy === 'match'} onClick={match} icon={<Play className="size-4" />}>
                  Run AI matching
                </Button>
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                <ListChecks className="size-4 text-brand-600" /> Shortlists from this JD
              </h3>
              <ul className="mt-3 space-y-2">
                {data.shortlists.map((s) => (
                  <li key={s.id}>
                    <Link to={`/recruiter/shortlists/${s.id}`} className="block rounded-lg border border-line px-3 py-2 hover:border-brand-200">
                      <p className="truncate text-[13.5px] font-medium text-ink">{s.name}</p>
                      <p className="text-[12px] text-muted">
                        {Math.min(20, s.eligibleCount)} shortlisted of {s.totalScreened} · {timeAgo(s.createdAt)}
                      </p>
                    </Link>
                  </li>
                ))}
                {!data.shortlists.length && <li className="text-[13.5px] text-muted">None yet.</li>}
              </ul>
            </Card>
          </aside>
        </div>
      )}
      <RequirementEditor value={editReq} onClose={() => setEditReq(null)} onSave={(r) => (upsertReq(r), setEditReq(null))} />
      <Modal open={showText} onClose={() => setShowText(false)} title={data.jd.title} size="lg">
        <pre className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-body">{data.jd.text}</pre>
      </Modal>
      <AnimatePresence>
        {busy === 'match' && <AnalyzingOverlay label="Matching candidates" steps={['Loading every visible candidate profile', 'Checking mandatory requirements', 'Collecting project, internship and resume evidence', 'Detecting hidden skills', 'Scoring and ranking eligible candidates']} />}
        {busy === 'analyze' && <AnalyzingOverlay label="Analyzing the job description" steps={['Reading the document', 'Separating mandatory and preferred requirements', 'Normalizing skill names']} />}
      </AnimatePresence>
    </PageTransition>
  );
}

function RequirementEditor({ value, onClose, onSave }: { value: Requirement | null; onClose: () => void; onSave: (r: Requirement) => void }) {
  const meta = useMeta();
  const [r, setR] = useState<Requirement | null>(value);
  const [err, setErr] = useState('');
  const [last, setLast] = useState<Requirement | null>(null);
  if (value !== last) {
    setLast(value);
    setR(value);
    setErr('');
  }
  const field = (children: ReactNode) => <div className="space-y-4">{children}</div>;
  const submit = () => {
    if (!r) return;
    let label = r.label.trim();
    if (r.category === 'skill') {
      if (!r.skill?.trim()) return setErr('Enter a skill');
      label = label || r.skill.trim();
    }
    if (r.category === 'education' && !label) label = `${(r.minLevel || 'bachelor')[0].toUpperCase() + (r.minLevel || 'bachelor').slice(1)}'s degree${r.fields?.length ? ' in ' + r.fields.join(' / ') : ''}`;
    if (r.category === 'experience' && !label) label = r.minYears ? `${r.minYears}+ years of experience` : r.minInternships ? `At least ${r.minInternships} internship(s)` : 'Freshers welcome';
    if (r.category === 'location' && !label) label = [...(r.cities || []), ...(r.states || [])].join(', ') || 'Any location';
    if (!label) return setErr('Add a description');
    onSave({ ...r, label });
  };
  return (
    <Modal
      open={!!value}
      onClose={onClose}
      title={r && r.label ? `Edit requirement` : 'Add requirement'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>Save requirement</Button>
        </>
      }
    >
      {r &&
        field(
          <>
            <Select label="Priority" value={r.priority} onChange={(e) => setR({ ...r, priority: e.target.value as Priority })} options={['mandatory', 'preferred', 'optional'].map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))} />
            {r.category === 'skill' && (
              <>
                <Input label="Skill" list="tl-req-skills" value={r.skill || ''} onChange={(e) => setR({ ...r, skill: e.target.value, label: e.target.value })} error={err} placeholder="e.g. React" />
                <datalist id="tl-req-skills">{meta?.skills.map((s) => <option key={s.name} value={s.name} />)}</datalist>
              </>
            )}
            {r.category === 'education' && (
              <>
                <Select label="Minimum level" value={r.minLevel || 'bachelor'} onChange={(e) => setR({ ...r, minLevel: e.target.value as Requirement['minLevel'], label: '' })} options={[{ value: 'diploma', label: 'Diploma' }, { value: 'bachelor', label: "Bachelor's" }, { value: 'master', label: "Master's" }, { value: 'phd', label: 'PhD' }]} />
                <TagInput label="Fields of study" value={r.fields || []} onChange={(v) => setR({ ...r, fields: v, label: '' })} suggestions={['Computer Science', 'Information Technology', 'Electronics', 'Data Science', 'Computer Applications']} />
              </>
            )}
            {r.category === 'experience' && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Input label="Min years" type="number" min={0} value={String(r.minYears ?? 0)} onChange={(e) => setR({ ...r, minYears: Number(e.target.value), label: '' })} />
                <Input label="Max years" type="number" min={0} value={r.maxYears !== undefined ? String(r.maxYears) : ''} onChange={(e) => setR({ ...r, maxYears: e.target.value ? Number(e.target.value) : undefined, label: '' })} />
                <Input label="Min internships" type="number" min={0} value={r.minInternships !== undefined ? String(r.minInternships) : ''} onChange={(e) => setR({ ...r, minInternships: e.target.value ? Number(e.target.value) : undefined, label: '' })} />
              </div>
            )}
            {r.category === 'location' && (
              <>
                <TagInput label="Cities" value={r.cities || []} onChange={(v) => setR({ ...r, cities: v, label: '' })} suggestions={meta?.cities || []} />
                <TagInput label="States" value={r.states || []} onChange={(v) => setR({ ...r, states: v, label: '' })} suggestions={meta?.states || []} />
                <TagInput label="Work modes" value={r.workModes || []} onChange={(v) => setR({ ...r, workModes: v.filter((m) => ['remote', 'hybrid', 'onsite'].includes(m)) as Requirement['workModes'], label: '' })} suggestions={['remote', 'hybrid', 'onsite']} />
              </>
            )}
            {r.category === 'certification' && <TagInput label="Keywords to match in certification names" value={r.keywords || []} onChange={(v) => setR({ ...r, keywords: v })} placeholder="e.g. AWS Certified" />}
            {r.category !== 'skill' && <Input label="Description shown to you" value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })} error={r.category === 'skill' ? undefined : err} placeholder="Generated automatically if left empty" />}
          </>
        )}
    </Modal>
  );
}
