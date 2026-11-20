import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { cn, initials } from '../../lib/utils';
import { avatarUrl } from '../../lib/api';
import { Button } from './Button';

export function Card({ className, children, as: As = 'div', ...rest }: { className?: string; children: ReactNode; as?: any } & Record<string, any>) {
  return (
    <As className={cn('tl-card-in rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]', className)} {...rest}>
      {children}
    </As>
  );
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4', className)}>
      <div className="min-w-0">
        <h3 className="text-[16px] font-semibold">{title}</h3>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

type Tone = 'neutral' | 'brand' | 'claim' | 'miss' | 'info' | 'dark';
const tones: Record<Tone, string> = {
  neutral: 'bg-mist text-body ring-line',
  brand: 'bg-brand-50 text-brand-800 ring-brand-100',
  claim: 'bg-claim-50 text-claim-600 ring-[#f3e2c0]',
  miss: 'bg-miss-50 text-miss-600 ring-[#f3d3d8]',
  info: 'bg-[#eef3fb] text-[#2b5aa6] ring-[#d7e3f6]',
  dark: 'bg-ink text-white ring-ink',
};
export function Badge({ tone = 'neutral', children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset [&>svg]:size-3', tones[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('tl-skeleton rounded-lg', className)} aria-hidden />;
}

export function SkeletonCards({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid gap-4', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="space-y-3 p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </Card>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-mist/50 px-6 py-12 text-center', className)}>
      {icon && <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-[var(--shadow-card)] [&>svg]:size-6">{icon}</div>}
      <h3 className="text-[16px] font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-[14px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-[#f3d3d8] bg-miss-50 p-5 sm:flex-row sm:items-center">
      <AlertTriangle className="size-5 shrink-0 text-miss-600" />
      <p className="flex-1 text-[14px] text-miss-600">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={<RefreshCw className="size-3.5" />} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Avatar({ name, path, size = 40, className }: { name: string; path?: string | null; size?: number; className?: string }) {
  const url = avatarUrl(path);
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return url ? (
    <img src={url} alt={name} width={size} height={size} className={cn('shrink-0 rounded-full object-cover ring-2 ring-white', className)} style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold ring-2 ring-white', className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `hsl(${hue} 32% 92%)`, color: `hsl(${hue} 40% 28%)` }}
    >
      {initials(name)}
    </span>
  );
}

export function ProgressBar({ value, className, tone = 'brand' }: { value: number; className?: string; tone?: 'brand' | 'claim' | 'miss' }) {
  const color = tone === 'brand' ? 'bg-brand-500' : tone === 'claim' ? 'bg-claim-600' : 'bg-miss-600';
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-mist-2', className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div className={cn('h-full rounded-full', color)} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}

export function ScoreRing({ value, size = 64, stroke = 6, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label || 'Score'} ${Math.round(value)} of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-mist-2)" strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="var(--color-brand-500)"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(100, value) / 100) }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <span className="absolute font-display font-semibold text-ink" style={{ fontSize: size * 0.28 }}>
        {Math.round(value)}
      </span>
    </div>
  );
}

export function PageHeader({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[26px] font-semibold leading-tight sm:text-[30px]">{title}</h1>
        {description && <p className="mt-1.5 text-[14.5px] text-muted">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('inline-flex flex-wrap gap-1 rounded-xl bg-mist p-1', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn('relative rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors', value === t.value ? 'text-ink' : 'text-muted hover:text-ink')}
        >
          {value === t.value && <motion.span layoutId={`tab-${tabs.map((x) => x.value).join('')}`} className="absolute inset-0 rounded-lg bg-white shadow-[var(--shadow-card)]" transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }} />}
          <span className="relative">
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 text-muted">{t.count}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600', className)} role="status" aria-label="Loading" />;
}
