import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

export interface TabDef {
  key: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}

/** Floating bottom tab bar with an animated active pill. */
export function TabBar({ tabs, active, onChange }: { tabs: TabDef[]; active: string; onChange: (k: string) => void }) {
  return (
    <nav className="safe-bottom pointer-events-none absolute inset-x-0 bottom-0 z-30 px-3" aria-label="Main">
      <div className="pointer-events-auto mx-auto flex max-w-md items-stretch rounded-[26px] border border-line/60 bg-white/95 p-1.5 shadow-[var(--shadow-bar)] backdrop-blur-xl">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <button key={t.key} onClick={() => onChange(t.key)} aria-current={on ? 'page' : undefined} className="relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] py-2">
              {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-[20px] bg-gradient-to-br from-blue-50 to-violet-50" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <motion.span animate={{ scale: on ? 1.08 : 1, y: on ? -1 : 0 }} className={cn('relative [&_svg]:size-[23px]', on ? 'text-blue' : 'text-muted')}>
                {t.icon}
                {!!t.badge && <span className="absolute -right-2 -top-1 flex min-w-[17px] items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold leading-[17px] text-white ring-2 ring-white">{t.badge > 99 ? '99+' : t.badge}</span>}
              </motion.span>
              <span className={cn('relative text-[11px] font-semibold', on ? 'text-ink' : 'text-muted')}>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Keeps every visited tab mounted (scroll position and data survive switching). */
export function TabPanels({ active, panels, visited }: { active: string; panels: Record<string, ReactNode>; visited: Set<string> }) {
  return (
    <>
      {Object.entries(panels).map(([k, node]) =>
        visited.has(k) ? (
          <motion.div key={k} className="absolute inset-0" initial={false} animate={{ opacity: k === active ? 1 : 0 }} transition={{ duration: 0.18 }} style={{ pointerEvents: k === active ? 'auto' : 'none', visibility: k === active ? 'visible' : 'hidden' }}>
            {node}
          </motion.div>
        ) : null
      )}
    </>
  );
}
