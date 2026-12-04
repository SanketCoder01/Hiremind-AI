/**
 * Shared dashboard charts (Recharts).
 * - Categorical colours are assigned in a fixed order and were checked for colour-blind
 *   separation. Every donut also lists names + values in its legend, so colour is never
 *   the only way to read it.
 */
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const CHART_COLORS = ['#12866f', '#2b6cc4', '#c98a12', '#c94f6d', '#7a5cc2', '#3fa9c9'];
const OTHER = '#9aa5ae';

export type Datum = { name: string; value: number };

/** Keep the first 5 slices and fold the rest into "Other" (a 7th hue is never generated). */
function fold(data: Datum[], max = 6): Datum[] {
  const rows = data.filter((d) => d.value > 0);
  if (rows.length <= max) return rows;
  const head = rows.slice(0, max - 1);
  const rest = rows.slice(max - 1).reduce((n, d) => n + d.value, 0);
  return [...head, { name: 'Other', value: rest }];
}

function Tip({ active, payload, label, unit, total }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  const name = label ?? p.name ?? p.payload?.name;
  const pct = total ? Math.round((p.value / total) * 100) : null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-[12.5px] shadow-[var(--shadow-lift)]">
      <p className="font-medium text-ink">{name}</p>
      <p className="text-muted">
        {p.value} {unit}
        {pct !== null ? ` · ${pct}%` : ''}
      </p>
    </div>
  );
}

/** Donut with the total in the middle and a legend that shows each value. */
export function DonutChart({ data, unit = '', centerLabel = 'Total', height = 200, colors }: { data: Datum[]; unit?: string; centerLabel?: string; height?: number; colors?: Record<string, string> }) {
  const rows = fold(data);
  const total = rows.reduce((n, d) => n + d.value, 0);
  const colorOf = (d: Datum, i: number) => colors?.[d.name] || (d.name === 'Other' ? OTHER : CHART_COLORS[i % CHART_COLORS.length]);
  if (!total) return <p className="py-10 text-center text-[13.5px] text-muted">No data yet.</p>;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={rows.length > 1 ? 1.5 : 0} stroke="#fff" strokeWidth={2} isAnimationActive>
              {rows.map((d, i) => (
                <Cell key={d.name} fill={colorOf(d, i)} />
              ))}
            </Pie>
            <Tooltip content={<Tip unit={unit} total={total} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[26px] font-semibold leading-none text-ink">{total}</span>
          <span className="mt-1 text-[11.5px] text-muted">{centerLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {rows.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2 text-[13px]">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colorOf(d, i) }} />
            <span className="min-w-0 flex-1 truncate text-body">{d.name}</span>
            <span className="font-medium tabular-nums text-ink">{d.value}</span>
            <span className="w-10 text-right tabular-nums text-muted">{Math.round((d.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Vertical bar chart (one series, one colour). */
export function ColumnChart({ data, unit = '', height = 220, color = 'var(--color-brand-500)' }: { data: Datum[]; unit?: string; height?: number; color?: string }) {
  if (!data.some((d) => d.value > 0)) return <p className="py-10 text-center text-[13.5px] text-muted">No data yet.</p>;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ left: -12, right: 8, top: 8, bottom: 0 }}>
        <CartesianGrid stroke="var(--color-line)" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 11.5, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} interval={0} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} width={40} />
        <Tooltip cursor={{ fill: 'var(--color-mist)' }} content={<Tip unit={unit} />} />
        <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}
