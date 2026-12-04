/**
 * A full-screen page: header with back button, a large title that shrinks into the header as you
 * scroll, pull-to-refresh, and an optional sticky footer (e.g. a Save button).
 */
import { useRef, useState, type ReactNode, type UIEvent } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'framer-motion';
import { ChevronLeft, Loader2, ArrowDown } from 'lucide-react';
import { useNav, useRoute } from '../lib/nav';
import { cn } from '../lib/utils';
import { haptic } from '../lib/env';

interface Props {
  title?: string;
  subtitle?: ReactNode;
  /** Large iOS-style title in the content (shrinks into the header on scroll). */
  large?: boolean;
  back?: boolean;
  left?: ReactNode;
  right?: ReactNode;
  onRefresh?: () => Promise<unknown> | void;
  footer?: ReactNode;
  children: ReactNode;
  /** Extra space at the bottom for the floating tab bar. */
  tabbar?: boolean;
  className?: string;
  headerClass?: string;
  noPad?: boolean;
  hero?: ReactNode;
}

const PULL = 72;

export function Screen({ title, subtitle, large, back, left, right, onRefresh, footer, children, tabbar, className, headerClass, noPad, hero }: Props) {
  const nav = useNav();
  const { depth } = useRoute();
  const showBack = back ?? depth > 0;
  const [scrolled, setScrolled] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // pull-to-refresh
  const pull = useMotionValue(0);
  const spin = useTransform(pull, [0, PULL], [0, 180]);
  const opacity = useTransform(pull, [0, PULL * 0.6], [0, 1]);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const armed = useRef(false);

  const onScroll = (e: UIEvent<HTMLDivElement>) => setScrolled(e.currentTarget.scrollTop > (large ? 44 : 4));

  const onTouchStart = (e: React.TouchEvent) => {
    if (!onRefresh || refreshing) return;
    if ((scrollRef.current?.scrollTop ?? 1) <= 0) start.current = e.touches[0]!.clientY;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (start.current === null) return;
    const d = e.touches[0]!.clientY - start.current;
    if (d <= 0) return pull.set(0);
    const v = Math.min(PULL * 1.6, d * 0.5);
    pull.set(v);
    if (v >= PULL && !armed.current) {
      armed.current = true;
      haptic('light');
    } else if (v < PULL) armed.current = false;
  };
  const onTouchEnd = async () => {
    if (start.current === null) return;
    start.current = null;
    if (pull.get() >= PULL && onRefresh) {
      setRefreshing(true);
      animate(pull, PULL * 0.8, { duration: 0.2 });
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        animate(pull, 0, { type: 'spring', stiffness: 400, damping: 35 });
      }
    } else animate(pull, 0, { type: 'spring', stiffness: 400, damping: 35 });
    armed.current = false;
  };

  return (
    <div className={cn('flex h-full flex-col bg-white', className)}>
      <header className={cn('safe-top relative z-20 shrink-0 bg-white/90 backdrop-blur-xl transition-shadow', scrolled && 'shadow-[0_1px_0_rgba(10,18,64,0.06)]', headerClass)}>
        <div className="flex h-[54px] items-center gap-1 px-2">
          <div className="flex min-w-[44px] items-center">
            {showBack ? (
              <button
                aria-label="Back"
                onClick={() => {
                  haptic('light');
                  nav.pop();
                }}
                className="tap flex size-10 items-center justify-center rounded-full"
              >
                <ChevronLeft className="size-7 text-ink" strokeWidth={2.2} />
              </button>
            ) : (
              left
            )}
          </div>
          <motion.div className="min-w-0 flex-1 text-center" initial={false} animate={{ opacity: !large || scrolled ? 1 : 0, y: !large || scrolled ? 0 : 6 }} transition={{ duration: 0.2 }}>
            <p className="truncate text-[16.5px] font-bold text-ink">{title}</p>
          </motion.div>
          <div className="flex min-w-[44px] items-center justify-end gap-0.5">{right}</div>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        {onRefresh && (
          <motion.div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center" style={{ opacity }}>
            <motion.span className="flex size-9 items-center justify-center rounded-full bg-white text-blue shadow-[var(--shadow-card)]" style={{ y: pull }}>
              {refreshing ? <Loader2 className="size-5 animate-spin" /> : <motion.span style={{ rotate: spin }}><ArrowDown className="size-5" /></motion.span>}
            </motion.span>
          </motion.div>
        )}
        <motion.div
          ref={scrollRef}
          onScroll={onScroll}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          style={{ y: onRefresh ? pull : undefined }}
          className="no-scrollbar h-full overflow-y-auto overscroll-contain"
        >
          {hero}
          <div className={cn(!noPad && 'px-4', tabbar ? 'pb-32' : footer ? 'pb-6' : 'pb-10')}>
            {large && title && (
              <div className="pb-1 pt-1">
                <h1 className="text-[30px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
                {subtitle && <div className="mt-1 text-[14px] text-muted">{subtitle}</div>}
              </div>
            )}
            {children}
          </div>
        </motion.div>
      </div>

      {footer && <div className="safe-bottom shrink-0 border-t border-line/70 bg-white/95 px-4 pt-3 backdrop-blur-xl">{footer}</div>}
    </div>
  );
}
