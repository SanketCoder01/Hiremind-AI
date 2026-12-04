/**
 * Hiremind AI wordmark: navy "Hiremind" with sparkle i-dots, a blue→purple "AI" and a sweeping arc.
 * Drawn in SVG + text so it stays sharp at every size. `tagline` adds "Smarter Hiring. Brighter Future.".
 */
import { useId } from 'react';
import { cn } from '../../lib/utils';

const NAVY = '#0a1240';
const BLUE = '#1767f0';
const PURPLE = '#8b3dff';

function Sparkle({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 10 10" aria-hidden className="absolute left-1/2 top-[0.03em] h-[0.34em] w-[0.34em] -translate-x-1/2">
      <path d="M5 0C5.5 3.7 6.3 4.5 10 5 6.3 5.5 5.5 6.3 5 10 4.5 6.3 3.7 5.5 0 5 3.7 4.5 4.5 3.7 5 0Z" fill={color} />
    </svg>
  );
}

/** A dotless "ı" with a sparkle where the dot would be. */
function SparkleI({ color }: { color: string }) {
  return (
    <span className="relative inline-block">
      ı<Sparkle color={color} />
    </span>
  );
}

export function HiremindLogo({ className, light, tagline, size = 26 }: { className?: string; light?: boolean; tagline?: boolean; size?: number }) {
  const gid = `hm-g-${useId().replace(/:/g, '')}`;
  const ink = light ? '#ffffff' : NAVY;
  return (
    <span className={cn('inline-flex flex-col items-center leading-none', className)} style={{ fontSize: size }} role="img" aria-label="Hiremind AI">
      <span aria-hidden className="relative inline-flex items-baseline gap-[0.2em] whitespace-nowrap pt-[0.42em] font-sans font-bold tracking-[-0.04em]">
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute left-[1.55em] right-[-0.12em] top-[0.02em] h-[0.78em] overflow-visible">
          <defs>
            <linearGradient id={gid} x1="0" x2="1">
              <stop offset="0" stopColor={BLUE} />
              <stop offset="1" stopColor={PURPLE} />
            </linearGradient>
          </defs>
          <path d="M0 26C22 12 52 2 80 1.2 95 .8 101 6 96 15 94 18 91 21 88 23 92 18 94 12 92 8.5 89 4.5 82 4 74 4.4 50 5.8 24 14 0 26Z" fill={`url(#${gid})`} />
        </svg>
        <span className="relative z-[1]" style={{ color: ink }}>
          H<SparkleI color={ink} />
          rem<SparkleI color={ink} />
          nd
        </span>
        <span className="relative z-[1] bg-clip-text text-transparent" style={{ backgroundImage: `linear-gradient(100deg, ${BLUE} 10%, ${PURPLE} 95%)` }}>
          AI
        </span>
      </span>
      {tagline && (
        <span aria-hidden className="mt-[0.3em] flex items-center gap-[0.6em] whitespace-nowrap text-[0.3em] font-medium tracking-[0.06em]" style={{ color: ink }}>
          <span className="h-px w-[3em] opacity-70" style={{ background: ink }} />
          Smarter Hiring. Brighter Future.
          <span className="h-px w-[3em] opacity-70" style={{ background: ink }} />
        </span>
      )}
    </span>
  );
}
