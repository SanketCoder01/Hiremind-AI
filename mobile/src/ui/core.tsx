import { forwardRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Loader2 } from 'lucide-react';
import { cn, initials } from '../lib/utils';
import { avatarUrl, haptic } from '../lib/env';

// ---------- Button ----------
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark' | 'outline';
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = 'primary', size = 'md', loading, icon, block, className, children, onClick, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic(variant === 'primary' ? 'medium' : 'light');
        onClick?.(e);
      }}
      className={cn(
        'tap inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap select-none disabled:opacity-50 disabled:active:scale-100 [&_svg]:shrink-0',
        size === 'sm' && 'h-9 rounded-xl px-3.5 text-[13.5px] [&_svg]:size-4',
        size === 'md' && 'h-12 rounded-2xl px-5 text-[15px] [&_svg]:size-[18px]',
        size === 'lg' && 'h-14 rounded-2xl px-6 text-[16px] [&_svg]:size-5',
        variant === 'primary' && 'grad-brand text-white shadow-[var(--shadow-float)]',
        variant === 'dark' && 'bg-navy text-white',
        variant === 'secondary' && 'bg-blue-50 text-blue-600',
        variant === 'outline' && 'border border-line bg-white text-ink',
        variant === 'ghost' && 'bg-transparent text-blue-600',
        variant === 'danger' && 'bg-bad-50 text-bad',
        block && 'w-full',
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ children, onClick, label, className, badge }: { children: ReactNode; onClick?: () => void; label: string; className?: string; badge?: number }) {
  return (
    <button
      aria-label={label}
      onClick={() => {
        haptic('light');
        onClick?.();
      }}
      className={cn('tap relative flex size-10 items-center justify-center rounded-full text-ink [&_svg]:size-[22px]', className)}
    >
      {children}
      {!!badge && <span className="absolute right-1 top-1 flex min-w-[17px] items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold leading-[17px] text-white ring-2 ring-white">{badge > 99 ? '99+' : badge}</span>}
    </button>
  );
}

// ---------- Card ----------
export function Card({ children, className, onClick, padded = true }: { children: ReactNode; className?: string; onClick?: () => void; padded?: boolean }) {
  const Cmp = onClick ? 'button' : 'div';
  return (
    <Cmp
      onClick={
        onClick
          ? () => {
              haptic('light');
              onClick();
            }
          : undefined
      }
      className={cn('block w-full rounded-[var(--radius-card)] border border-line/70 bg-white text-left shadow-[var(--shadow-card)]', padded && 'p-4', onClick && 'tap', className)}
    >
      {children}
    </Cmp>
  );
}

// ---------- Badge ----------
export type Tone = 'blue' | 'violet' | 'good' | 'bad' | 'warn' | 'gray' | 'navy';
const TONES: Record<Tone, string> = {
  blue: 'bg-blue-50 text-blue-600',
  violet: 'bg-violet-50 text-violet',
  good: 'bg-good-50 text-good',
  bad: 'bg-bad-50 text-bad',
  warn: 'bg-warn-50 text-warn',
  gray: 'bg-soft text-body',
  navy: 'bg-navy text-white',
};
export function Badge({ children, tone = 'gray', className, icon }: { children: ReactNode; tone?: Tone; className?: string; icon?: ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold leading-none whitespace-nowrap [&_svg]:size-3.5', TONES[tone], className)}>{icon}{children}</span>;
}

// ---------- Avatar ----------
const GRADS = ['from-[#1767f0] to-[#8b3dff]', 'from-[#12866f] to-[#3fa9c9]', 'from-[#c98a12] to-[#c94f6d]', 'from-[#7a5cc2] to-[#2b6cc4]', 'from-[#0a1240] to-[#1767f0]'];
export function Avatar({ name, path, size = 44, className }: { name?: string | null; path?: string | null; size?: number; className?: string }) {
  const [broken, setBroken] = useState(false);
  const src = avatarUrl(path);
  const g = GRADS[((name || '?').charCodeAt(0) || 0) % GRADS.length];
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-semibold text-white', g, className)} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {src && !broken ? <img src={src} alt="" className="size-full object-cover" onError={() => setBroken(true)} /> : initials(name)}
    </span>
  );
}

// ---------- Skeleton / Empty / Error ----------
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-2xl', className)} />;
}
export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line/70 p-4">
          <Skeleton className="size-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-6 py-12 text-center">
      <div className="floaty mb-5 flex size-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-blue-50 to-violet-50 text-blue [&_svg]:size-9">{icon}</div>
      <p className="text-[17px] font-semibold text-ink">{title}</p>
      {text && <p className="mt-1.5 max-w-[280px] text-[14px] leading-relaxed text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl bg-bad-50 p-4 text-[14px] text-bad">
      <p className="font-medium">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 text-[13px] font-semibold underline">
          Try again
        </button>
      )}
    </div>
  );
}

// ---------- Progress ring ----------
export function Ring({ value, size = 72, stroke = 7, children, id = 'ring' }: { value: number; size?: number; stroke?: number; children?: ReactNode; id?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={`g-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#1767f0" />
            <stop offset="1" stopColor="#8b3dff" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef0f7" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#g-${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * v) / 100 }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Bar({ value, max = 100, tone = 'brand' }: { value: number; max?: number; tone?: 'brand' | 'good' | 'warn' | 'bad' }) {
  const pct = max ? Math.max(2, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-soft">
      <motion.div
        className={cn('h-full rounded-full', tone === 'brand' && 'grad-brand', tone === 'good' && 'bg-good', tone === 'warn' && 'bg-warn', tone === 'bad' && 'bg-bad')}
        initial={{ width: 0 }}
        whileInView={{ width: `${pct}%` }}
        viewport={{ once: true }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

// ---------- Scroll reveal ----------
export function Reveal({ children, delay = 0, className, i = 0 }: { children: ReactNode; delay?: number; className?: string; i?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '0px 0px -30px 0px' }}
      transition={{ duration: 0.5, delay: delay + Math.min(i, 8) * 0.05, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

// ---------- Sections & rows ----------
export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('mt-6', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-end justify-between px-0.5">
          <h2 className="text-[17px] font-bold tracking-tight text-ink">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function SeeAll({ onClick, label = 'See all' }: { onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} className="tap text-[13.5px] font-semibold text-blue">
      {label}
    </button>
  );
}

export function ListRow({ icon, title, sub, right, onClick, danger, tone = 'blue' }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; danger?: boolean; tone?: Tone }) {
  const Cmp = onClick ? 'button' : 'div';
  return (
    <Cmp
      onClick={
        onClick
          ? () => {
              haptic('light');
              onClick();
            }
          : undefined
      }
      className={cn('flex w-full items-center gap-3.5 px-4 py-3.5 text-left', onClick && 'active:bg-soft')}
    >
      {icon && <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-5', danger ? TONES.bad : TONES[tone])}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[15px] font-semibold', danger ? 'text-bad' : 'text-ink')}>{title}</span>
        {sub && <span className="mt-0.5 block truncate text-[13px] text-muted">{sub}</span>}
      </span>
      {right}
      {onClick && !right && <ChevronRight className="size-5 shrink-0 text-faint" />}
    </Cmp>
  );
}

export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('divide-y divide-line/70 overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-white shadow-[var(--shadow-card)]', className)}>{children}</div>;
}

export function Stat({ label, value, icon, tone = 'blue', onClick }: { label: string; value: ReactNode; icon: ReactNode; tone?: Tone; onClick?: () => void }) {
  return (
    <Card onClick={onClick} className="!p-3.5">
      <span className={cn('mb-2.5 flex size-9 items-center justify-center rounded-xl [&_svg]:size-[18px]', TONES[tone])}>{icon}</span>
      <p className="text-[22px] font-bold leading-none tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-[12.5px] font-medium text-muted">{label}</p>
    </Card>
  );
}

export function Pill({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      onClick={() => {
        haptic('light');
        onClick?.();
      }}
      className={cn('tap shrink-0 rounded-full px-4 py-2 text-[13.5px] font-semibold transition-colors', active ? 'bg-navy text-white' : 'bg-soft text-body')}
    >
      {children}
    </button>
  );
}

export function Divider({ label }: { label?: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-[12px] font-medium text-faint">
      <span className="h-px flex-1 bg-line" />
      {label}
      {label && <span className="h-px flex-1 bg-line" />}
    </div>
  );
}
