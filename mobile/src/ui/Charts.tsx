/** Small, touch-friendly charts (SVG). Colours: validated categorical palette, values always labelled. */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

export const PALETTE = ['#12866f', '#2b6cc4', '#c98a12', '#c94f6d', '#7a5cc2', '#3fa9c9'];

export function Donut({ data, size = 132, center }: { data: { name: string; value: number }[]; size?: number; center?: { value: string | number; label: string } }) {
  const [active, setActive] = useState<number | null>(null);
  const items = data.filter((d) => d.value > 0).slice(0, 6);
  const total = items.reduce((s, d) => s + d.value, 0);
  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const shown = active !== null ? items[active] : null;
  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f3f9" strokeWidth={16} />
          {total > 0 &&
            items.map((d, i) => {
              const len = (d.value / total) * c;
              const gap = items.length > 1 ? 3 : 0;
              const el = (
                <motion.circle
                  key={d.name}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={PALETTE[i % PALETTE.length]}
                  strokeWidth={active === i ? 20 : 16}
                  strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                  strokeDashoffset={-acc}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08, duration: 0.4 }}
                  onClick={() => setActive(active === i ? null : i)}
                  style={{ cursor: 'pointer' }}
                />
              );
              acc += len;
              return el;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[22px] font-bold leading-none text-ink">{shown ? shown.value : center?.value ?? total}</span>
          <span className="mt-1 max-w-[80px] truncate text-[11px] font-medium text-muted">{shown ? shown.name : center?.label ?? 'Total'}</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-2">
        {items.map((d, i) => (
          <li key={d.name}>
            <button onClick={() => setActive(active === i ? null : i)} className={cn('flex w-full items-center gap-2 text-left text-[13px]', active !== null && active !== i && 'opacity-50')}>
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
              <span className="min-w-0 flex-1 truncate text-body">{d.name}</span>
              <span className="font-semibold text-ink">{d.value}</span>
            </button>
          </li>
        ))}
        {!items.length && <li className="text-[13px] text-muted">No data yet</li>}
      </ul>
    </div>
  );
}

/** Horizontal bars with the value at the end (single series, brand colour). */
export function HBars({ data, max }: { data: { name: string; value: number }[]; max?: number }) {
  const m = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3">
      {data.map((d, i) => (
        <li key={d.name}>
          <div className="mb-1 flex items-center justify-between text-[13px]">
            <span className="truncate font-medium text-body">{d.name}</span>
            <span className="ml-2 font-semibold text-ink">{d.value}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-soft">
            <motion.div className="grad-brand h-full rounded-full" initial={{ width: 0 }} whileInView={{ width: `${Math.max(3, (d.value / m) * 100)}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
