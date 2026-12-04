/** Hiremind AI brand pieces for the app: the app mark (H + swoosh + sparkle) and the wordmark. */
import { useId } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

const NAVY = '#0a1240';
const BLUE = '#1767f0';
const PURPLE = '#8b3dff';
const SPARK = 'M5 0C5.5 3.7 6.3 4.5 10 5 6.3 5.5 5.5 6.3 5 10 4.5 6.3 3.7 5.5 0 5 3.7 4.5 4.5 3.7 5 0Z';

/** App icon mark. `animate` draws the swoosh and pops the H in (used on the splash screen). */
export function AppMark({ size = 56, animate = false, rounded = true, className }: { size?: number; animate?: boolean; rounded?: boolean; className?: string }) {
  const g = `am-${useId().replace(/:/g, '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={BLUE} />
          <stop offset="1" stopColor={PURPLE} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx={rounded ? 16 : 0} fill={NAVY} />
      <motion.path
        d="M8 44C18 28 34 16 50 13c6-1 9 2 6 8-1 2-3 4-5 6 2-3 2-6 1-8-2-2-6-2-10-1C30 21 18 31 8 44Z"
        fill={`url(#${g})`}
        initial={animate ? { opacity: 0, pathLength: 0, x: -10 } : false}
        animate={{ opacity: 1, pathLength: 1, x: 0 }}
        transition={{ duration: 0.8, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
      />
      <motion.path
        d="M18 20h7v10h12V20h7v28h-7V36H25v12h-7z"
        fill="#fff"
        initial={animate ? { opacity: 0, scale: 0.6 } : false}
        animate={{ opacity: 1, scale: 1 }}
        style={{ transformOrigin: '31px 34px' }}
        transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
      />
      <motion.path
        d="M51 33c.5 3.3 1.2 4 4.5 4.5-3.3.5-4 1.2-4.5 4.5-.5-3.3-1.2-4-4.5-4.5 3.3-.5 4-1.2 4.5-4.5z"
        fill="#fff"
        className="twinkle"
        initial={animate ? { opacity: 0, scale: 0 } : false}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.9, type: 'spring', stiffness: 300, damping: 12 }}
      />
    </svg>
  );
}

function SparkI({ color }: { color: string }) {
  return (
    <span className="relative inline-block">
      ı
      <svg viewBox="0 0 10 10" aria-hidden className="twinkle absolute left-1/2 top-[0.03em] h-[0.34em] w-[0.34em] -translate-x-1/2">
        <path d={SPARK} fill={color} />
      </svg>
    </span>
  );
}

/** "Hiremind AI" wordmark with sparkle i-dots and the swoosh. */
export function Wordmark({ size = 28, light, tagline, className }: { size?: number; light?: boolean; tagline?: boolean; className?: string }) {
  const g = `wm-${useId().replace(/:/g, '')}`;
  const ink = light ? '#fff' : NAVY;
  return (
    <span className={cn('inline-flex flex-col items-center leading-none', className)} style={{ fontSize: size }} role="img" aria-label="Hiremind AI">
      <span aria-hidden className="relative inline-flex items-baseline gap-[0.2em] whitespace-nowrap pt-[0.42em] font-bold tracking-[-0.04em]">
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute left-[1.55em] right-[-0.12em] top-[0.02em] h-[0.78em] overflow-visible">
          <defs>
            <linearGradient id={g} x1="0" x2="1">
              <stop offset="0" stopColor={BLUE} />
              <stop offset="1" stopColor={PURPLE} />
            </linearGradient>
          </defs>
          <path d="M0 26C22 12 52 2 80 1.2 95 .8 101 6 96 15 94 18 91 21 88 23 92 18 94 12 92 8.5 89 4.5 82 4 74 4.4 50 5.8 24 14 0 26Z" fill={`url(#${g})`} />
        </svg>
        <span className="relative z-[1]" style={{ color: ink }}>
          H<SparkI color={ink} />
          rem<SparkI color={ink} />
          nd
        </span>
        <span className="relative z-[1] grad-text">AI</span>
      </span>
      {tagline && (
        <span aria-hidden className="mt-[0.35em] text-[0.32em] font-medium tracking-[0.06em]" style={{ color: ink, opacity: 0.8 }}>
          Smarter Hiring. Brighter Future.
        </span>
      )}
    </span>
  );
}
