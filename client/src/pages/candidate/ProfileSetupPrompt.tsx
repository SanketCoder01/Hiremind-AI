/**
 * "Complete your profile" popup on the candidate dashboard.
 * Shown ~2.5 s after the dashboard opens while the profile is still incomplete. The candidate
 * chooses: auto-fill from their resume (upload one if needed) or fill in manually (opens the
 * Education page). "Remind me later" hides it until the next login; "Don't show again" hides it
 * for good on this browser.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wand2, PenLine, Upload, FileText, ArrowRight } from 'lucide-react';
import { Modal, useToast } from '../../components/ui/Overlay';
import { Button } from '../../components/ui/Button';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { ResumeAutofillModal } from './ResumeAutofill';

interface Props {
  userId: string;
  completion: number;
  counts: { education: number; projects: number; skills: number };
  resume?: { uploaded: boolean; readable: boolean };
  onSaved: () => void;
}

const laterKey = (id: string) => `hiremind-setup-later-${id}`;
const neverKey = (id: string) => `hiremind-setup-never-${id}`;

export function ProfileSetupPrompt({ userId, completion, counts, resume, onSaved }: Props) {
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'choose' | 'upload'>('choose');
  const [never, setNever] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [autofill, setAutofill] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const incomplete = completion < 80 || counts.education === 0 || counts.projects === 0 || counts.skills < 3;

  useEffect(() => {
    if (!incomplete) return;
    try {
      if (localStorage.getItem(neverKey(userId)) || sessionStorage.getItem(laterKey(userId))) return;
    } catch {
      /* storage blocked: still show */
    }
    const t = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(t);
    // Only decide once per dashboard visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const remember = () => {
    try {
      sessionStorage.setItem(laterKey(userId), '1');
      if (never) localStorage.setItem(neverKey(userId), '1');
    } catch {
      /* ignore */
    }
  };
  const close = () => {
    remember();
    setOpen(false);
  };

  const chooseManual = () => {
    close();
    nav('/candidate/education');
  };

  const chooseAutofill = () => {
    if (resume?.readable) {
      close();
      setAutofill(true);
    } else setStep('upload');
  };

  const upload = async (file?: File) => {
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) return toast.error('Upload a PDF or DOCX file');
    if (file.size > 5 * 1024 * 1024) return toast.error('Resume must be 5 MB or smaller');
    setUploading(true);
    try {
      const r = await api.upload<{ readable: boolean }>('/candidate/resume', file);
      onSaved();
      if (r.readable) {
        close();
        setAutofill(true);
      } else {
        toast.info('Resume uploaded, but we could not read its text', 'It may be a scanned image. Please fill in your details manually.');
        chooseManual();
      }
    } catch (e) {
      toast.error('Upload failed', (e as ApiError).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const Option = ({ icon, title, text, onClick, primary }: { icon: React.ReactNode; title: string; text: string; onClick: () => void; primary?: boolean }) => (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors',
        primary ? 'border-brand-300 bg-brand-50/60 hover:border-brand-500' : 'border-line bg-white hover:border-brand-300'
      )}
    >
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5', primary ? 'bg-brand-600 text-white' : 'bg-mist text-brand-700')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{text}</span>
      </span>
      <ArrowRight className="mt-3 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </button>
  );

  return (
    <>
      <Modal
        open={open}
        onClose={close}
        title={step === 'choose' ? 'Let’s complete your profile' : 'Upload your resume'}
        description={
          step === 'choose'
            ? `Your profile is ${completion}% complete. Recruiters find you through your education, skills and projects. How would you like to add them?`
            : 'We will read it and suggest your skills, education, projects, internships and links. You review everything before it is saved.'
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-[13px] text-muted">
              <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} className="size-4 accent-[var(--color-brand-600)]" />
              Don’t show this again
            </label>
            <div className="flex gap-2">
              {step === 'upload' && (
                <Button variant="secondary" onClick={() => setStep('choose')}>
                  Back
                </Button>
              )}
              <Button variant="ghost" onClick={close}>
                Remind me later
              </Button>
            </div>
          </div>
        }
      >
        {step === 'choose' ? (
          <div className="space-y-3">
            <Option
              primary
              icon={<Wand2 />}
              title="Auto-fill from my resume"
              text={resume?.readable ? 'Use the resume you already uploaded. Takes a few seconds.' : 'Upload your resume (PDF or DOCX) and we fill the details for you.'}
              onClick={chooseAutofill}
            />
            <Option icon={<PenLine />} title="Fill in manually" text="Start with your education, then add skills, projects and internships step by step." onClick={chooseManual} />
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-line p-8 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <FileText className="size-6" />
            </span>
            <p className="mt-3 text-[14px] text-body">PDF or DOCX with selectable text, up to 5 MB</p>
            <input ref={fileRef} type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <Button className="mt-4" loading={uploading} icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>
              Choose resume
            </Button>
          </div>
        )}
      </Modal>
      <ResumeAutofillModal open={autofill} onClose={() => setAutofill(false)} onSaved={onSaved} />
    </>
  );
}
