import { clsx, type ClassValue } from 'clsx';
import type { PipelineStatus } from './types';

export const cn = (...v: ClassValue[]) => clsx(v);

export function timeAgo(iso?: string | null) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso.length === 7 ? iso + '-01' : iso).toLocaleDateString('en-IN', { day: iso.length > 7 ? 'numeric' : undefined, month: 'short', year: 'numeric' }) : '';

export const fmtMonth = (ym?: string | null) => (ym ? new Date(ym.slice(0, 7) + '-01').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'Present');

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export const STATUS_LABEL: Record<PipelineStatus, string> = {
  matched: 'Matched',
  shortlisted: 'Shortlisted',
  interview_invited: 'Interview invited',
  interview_scheduled: 'Interview scheduled',
  interview_completed: 'Interview completed',
  selected: 'Selected',
  rejected: 'Rejected',
};

export const STATUS_ORDER: PipelineStatus[] = ['matched', 'shortlisted', 'interview_invited', 'interview_scheduled', 'interview_completed', 'selected', 'rejected'];

export function nextStatuses(s: PipelineStatus): PipelineStatus[] {
  if (s === 'selected') return [];
  if (s === 'rejected') return ['shortlisted'];
  const i = STATUS_ORDER.indexOf(s);
  return STATUS_ORDER.slice(i + 1);
}

export const pluralize = (n: number, word: string, plural = word + 's') => `${n} ${n === 1 ? word : plural}`;

export const modeLabel = (m: string) => (m === 'onsite' ? 'On-site' : m === 'phone' ? 'Phone' : m === 'video' ? 'Video call' : m[0]?.toUpperCase() + m.slice(1));
