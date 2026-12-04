import { clsx, type ClassValue } from 'clsx';
import type { PipelineStatus } from './types';

export const cn = (...v: ClassValue[]) => clsx(v);

export function timeAgo(iso?: string | null) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso.length === 7 ? iso + '-01' : iso).toLocaleDateString('en-IN', { day: iso.length > 7 ? 'numeric' : undefined, month: 'short', year: 'numeric' }) : '';

export const fmtMonth = (ym?: string | null) => (ym ? new Date(ym.slice(0, 7) + '-01').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'Present');

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export const initials = (name?: string | null) =>
  (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export const firstName = (name?: string | null) => (name || '').trim().split(/\s+/)[0] || 'there';

export const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export const STATUS_LABEL: Record<PipelineStatus, string> = {
  matched: 'Matched',
  shortlisted: 'Shortlisted',
  interview_invited: 'Interview invited',
  interview_scheduled: 'Interview scheduled',
  interview_completed: 'Interview done',
  selected: 'Selected',
  rejected: 'Not selected',
};

export const STATUS_ORDER: PipelineStatus[] = ['matched', 'shortlisted', 'interview_invited', 'interview_scheduled', 'interview_completed', 'selected', 'rejected'];

export function nextStatuses(s: PipelineStatus): PipelineStatus[] {
  if (s === 'selected') return [];
  if (s === 'rejected') return ['shortlisted'];
  return STATUS_ORDER.slice(STATUS_ORDER.indexOf(s) + 1);
}

export const statusTone = (s: string): 'blue' | 'violet' | 'good' | 'bad' | 'warn' | 'gray' =>
  s === 'selected' ? 'good' : s === 'rejected' ? 'bad' : s.startsWith('interview') ? 'violet' : s === 'shortlisted' ? 'blue' : 'gray';

export const plural = (n: number, w: string, p = w + 's') => `${n} ${n === 1 ? w : p}`;

export const modeLabel = (m: string) => (m === 'onsite' ? 'On-site' : m === 'phone' ? 'Phone' : m === 'video' ? 'Video call' : m);

export const today = () => new Date().toISOString().slice(0, 10);
