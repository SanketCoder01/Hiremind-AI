import { forwardRef, type ButtonHTMLAttributes, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle' | 'dark';
type Size = 'sm' | 'md' | 'lg';

const base =
  'relative overflow-hidden inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background,box-shadow,color,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap select-none';
const variants: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-[0_1px_0_rgb(255_255_255/0.15)_inset,0_1px_2px_rgb(8_89_74/0.4)] hover:bg-brand-700',
  dark: 'bg-ink text-white hover:bg-brand-900',
  secondary: 'bg-white text-ink ring-1 ring-line hover:ring-brand-300 hover:bg-mist',
  ghost: 'text-body hover:bg-mist hover:text-ink',
  subtle: 'bg-brand-50 text-brand-700 hover:bg-brand-100',
  danger: 'bg-miss-600 text-white hover:brightness-95',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-[15px]',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  to?: string;
}

/** Material-style press ripple from the pointer position (skipped for reduced motion). */
function ripple(e: RPointerEvent<HTMLElement>) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const d = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'tl-ripple';
  Object.assign(s.style, { width: `${d}px`, height: `${d}px`, left: `${e.clientX - r.left - d / 2}px`, top: `${e.clientY - r.top - d / 2}px` });
  el.appendChild(s);
  setTimeout(() => s.remove(), 650);
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, to, className, children, disabled, type = 'button', ...rest },
  ref
) {
  const cls = cn(base, variants[variant], sizes[size], className);
  const inner = (
    <>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </>
  );
  if (to && !disabled) {
    return (
      <Link to={to} className={cls} onPointerDown={ripple}>
        {inner}
      </Link>
    );
  }
  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
      onPointerDown={(e) => {
        ripple(e);
        rest.onPointerDown?.(e);
      }}
    >
      {inner}
    </button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-ink disabled:opacity-40', className)}
      {...rest}
    >
      {children}
    </button>
  );
}
