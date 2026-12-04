import { useEffect, useState } from 'react';
import { ChevronDown, CalendarPlus, UserCheck, PartyPopper, XCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Field';
import { Modal, useConfirm, useToast } from '../../components/ui/Overlay';
import { api, ApiError } from '../../lib/api';
import { celebrate } from '../../components/fx/interactive';
import { STATUS_LABEL, cn, nextStatuses } from '../../lib/utils';
import type { Interview, PipelineStatus, PlacementInfo } from '../../lib/types';

const STATUS_COPY: Partial<Record<PipelineStatus, { confirm: string; tone?: 'danger' }>> = {
  shortlisted: { confirm: 'The candidate will be notified that they have been shortlisted.' },
  interview_completed: { confirm: 'Marks the interview as completed and notifies the candidate.' },
  selected: { confirm: 'This is a final decision. The candidate will receive a “Congratulations! You have been selected” notification and email.' },
  rejected: { confirm: 'The candidate will be told the recruiter is not moving forward. You can re-open them later by shortlisting again.', tone: 'danger' },
};

/** Status change control with confirmation for every candidate-visible change. */
export function StatusActions({ matchId, status, candidateName, onChanged, onInvite, compact, placement }: { matchId: string; status: PipelineStatus; candidateName: string; onChanged: () => void; onInvite: () => void; compact?: boolean; placement?: PlacementInfo | null }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const options = nextStatuses(status).filter((s) => s !== 'interview_scheduled');
  const change = async (to: PipelineStatus) => {
    setOpen(false);
    // Already placed with another company: the recruiter can still try to make an offer.
    const elsewhere = placement?.placed ? placement.placements.filter((p) => !p.byYou) : [];
    if (elsewhere.length && to !== 'rejected') {
      const where = elsewhere.map((p) => p.company).join(', ');
      const ok = await confirm({
        title: `${candidateName} is already placed`,
        message: placement!.openToOffers
          ? `${candidateName} has been selected by ${where}, but is open to more offers. Do you want to try to make an offer?`
          : `${candidateName} has been selected by ${where} and has said they are not looking for more offers. You can still try, but they may decline. Continue?`,
        confirmLabel: 'Try to make an offer',
      });
      if (!ok) return;
    }
    if (to === 'interview_invited') return onInvite();
    const copy = STATUS_COPY[to];
    if (!(await confirm({ title: `${STATUS_LABEL[to]}: ${candidateName}?`, message: copy?.confirm || 'The candidate will be notified of this status change.', confirmLabel: STATUS_LABEL[to], tone: copy?.tone }))) return;
    setBusy(true);
    try {
      await api.post(`/recruiter/matches/${matchId}/status`, { status: to });
      toast.success(`${candidateName}: ${STATUS_LABEL[to]}`, 'Candidate notified in real time.');
      if (to === 'selected') celebrate();
      onChanged();
    } catch (e) {
      toast.error('Status not changed', (e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  if (!options.length) return <span className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700"><CheckCircle2 className="size-4" /> Final decision made</span>;
  const primary: PipelineStatus | null = status === 'matched' ? 'shortlisted' : status === 'shortlisted' ? 'interview_invited' : status === 'interview_completed' ? 'selected' : status === 'rejected' ? 'shortlisted' : null;
  const icon = (s: PipelineStatus) => (s === 'shortlisted' ? (status === 'rejected' ? <RotateCcw className="size-4" /> : <UserCheck className="size-4" />) : s === 'interview_invited' ? <CalendarPlus className="size-4" /> : s === 'selected' ? <PartyPopper className="size-4" /> : s === 'rejected' ? <XCircle className="size-4" /> : <CheckCircle2 className="size-4" />);
  return (
    <div className="relative inline-flex">
      {primary && (
        <Button size={compact ? 'sm' : 'md'} loading={busy} onClick={() => change(primary)} icon={icon(primary)} className="rounded-r-none">
          {primary === 'interview_invited' ? 'Invite for interview' : status === 'rejected' ? 'Re-open (shortlist)' : STATUS_LABEL[primary]}
        </Button>
      )}
      <Button size={compact ? 'sm' : 'md'} variant={primary ? 'primary' : 'secondary'} className={cn(primary && 'rounded-l-none border-l border-white/20 px-2')} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="More status actions">
        {!primary && 'Update status'}
        <ChevronDown className="size-4" />
      </Button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.ul role="menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="absolute right-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-lift)]">
              {options.map((s) => (
                <li key={s}>
                  <button role="menuitem" onClick={() => change(s)} className={cn('flex w-full items-center gap-2 px-3.5 py-2 text-left text-[13.5px] hover:bg-mist', s === 'rejected' ? 'text-miss-600' : 'text-ink')}>
                    {icon(s)}
                    {s === 'interview_invited' ? 'Invite for interview' : status === 'rejected' && s === 'shortlisted' ? 'Re-open (shortlist)' : `Mark as ${STATUS_LABEL[s].toLowerCase()}`}
                  </button>
                </li>
              ))}
            </motion.ul>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Create or update an interview. */
export function InterviewModal({ open, onClose, matchId, candidateName, existing, onSaved }: { open: boolean; onClose: () => void; matchId?: string; candidateName: string; existing?: Interview | null; onSaved: () => void }) {
  const toast = useToast();
  const blank = { date: '', time: '', durationMin: '45', mode: 'video', meetingLink: '', location: '', message: '' };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(existing ? { date: existing.date || '', time: existing.time || '', durationMin: String(existing.durationMin || 45), mode: existing.mode, meetingLink: existing.meetingLink || '', location: existing.location || '', message: '' } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing]);
  const today = new Date().toISOString().slice(0, 10);
  const submit = async () => {
    const er: Record<string, string> = {};
    if ((f.date && !f.time) || (!f.date && f.time)) er[f.date ? 'time' : 'date'] = 'Set both a date and a time, or leave both empty to send an invitation only';
    if (f.date && f.date < today) er.date = 'Pick a date in the future';
    if (f.mode === 'video' && f.meetingLink && !/^https?:\/\//.test(f.meetingLink)) er.meetingLink = 'Enter a full link starting with https://';
    if (f.mode === 'onsite' && f.date && !f.location.trim()) er.location = 'Add the interview address';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      if (existing) await api.patch(`/recruiter/interviews/${existing.id}`, { date: f.date, time: f.time, durationMin: Number(f.durationMin), mode: f.mode, meetingLink: f.meetingLink, location: f.location });
      else await api.post('/recruiter/interviews', { matchId, ...f, durationMin: Number(f.durationMin) });
      toast.success(existing ? 'Interview updated' : f.date ? 'Interview scheduled' : 'Interview invitation sent', `${candidateName} has been notified.`);
      onSaved();
      onClose();
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields || {});
      toast.error('Could not save interview', err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? `Update interview with ${candidateName}` : `Invite ${candidateName} for interview`}
      description="Leave the date empty to send an invitation now and schedule later."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={submit} icon={<CalendarPlus className="size-4" />}>
            {existing ? 'Save changes' : f.date ? 'Schedule interview' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Date" type="date" min={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} error={errors.date} />
        <Input label="Time" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} error={errors.time} />
        <Select label="Mode" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} options={[{ value: 'video', label: 'Video call' }, { value: 'phone', label: 'Phone' }, { value: 'onsite', label: 'On-site' }]} />
        <Select label="Duration" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })} options={['30', '45', '60', '90', '120'].map((d) => ({ value: d, label: `${d} minutes` }))} />
        {f.mode === 'video' && <Input wrapperClass="sm:col-span-2" label="Meeting link" placeholder="https://meet.google.com/…" value={f.meetingLink} onChange={(e) => setF({ ...f, meetingLink: e.target.value })} error={errors.meetingLink} />}
        {f.mode === 'onsite' && <Input wrapperClass="sm:col-span-2" label="Location / address" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} error={errors.location} />}
        {!existing && <Textarea wrapperClass="sm:col-span-2" label="Message to candidate (optional)" rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}
      </div>
    </Modal>
  );
}
