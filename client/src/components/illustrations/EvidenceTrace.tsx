import { motion } from 'framer-motion';
import { FolderGit2, Briefcase, Award, FileText, Sparkles } from 'lucide-react';
import { TiltCard } from '../fx';
import { useReduced } from '../../lib/hooks';

/**
 * Hero visual: an illustrative (example) trace from JD requirements to the candidate
 * evidence that proves them. Layers sit at different Z depths inside a tilting 3D card.
 */
const REQS = [
  { label: 'React', state: 'demonstrated', y: 54 },
  { label: 'AWS', state: 'demonstrated', y: 118 },
  { label: 'Docker', state: 'inferred', y: 182 },
  { label: 'SQL', state: 'claimed', y: 246 },
] as const;

const SOURCES = [
  { icon: <FolderGit2 />, kind: 'Project', title: 'E-commerce storefront', line: 'Developed reusable React components…', y: 40 },
  { icon: <Briefcase />, kind: 'Internship', title: 'Cloud deployment intern', line: 'Deployed services on AWS Lambda…', y: 132 },
  { icon: <FileText />, kind: 'Project', title: 'Workout planner API', line: 'Containerized the backend using Docker…', y: 224 },
];

const LINKS: [number, number, 'solid' | 'dashed'][] = [
  [0, 0, 'solid'],
  [1, 1, 'solid'],
  [1, 0, 'solid'],
  [2, 2, 'dashed'],
];

export function EvidenceTrace() {
  const reduced = useReduced();
  const color = (s: string) => (s === 'claimed' ? 'var(--color-claim-600)' : 'var(--color-brand-500)');
  return (
    <TiltCard max={7} className="relative mx-auto w-full max-w-[560px]" style={{ perspective: 1100 }}>
      <div className="relative rounded-[22px] border border-line bg-white p-5 shadow-[var(--shadow-lift)]" style={{ transform: 'translateZ(0px)' }}>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full bg-brand-50 font-display text-[13px] font-semibold text-brand-800">AK</span>
            <div>
              <p className="text-[14px] font-semibold leading-tight text-ink">Example candidate</p>
              <p className="text-[12px] text-muted">B.E. Computer Engineering, Pune</p>
            </div>
          </div>
          <span className="rounded-lg bg-brand-600 px-2.5 py-1 font-display text-[15px] font-semibold text-white">91</span>
        </div>

        <div className="relative h-[290px]">
          {/* connectors */}
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 520 290" preserveAspectRatio="none" aria-hidden>
            {LINKS.map(([r, s, style], i) => {
              const y1 = REQS[r].y - 14 + 14;
              const y2 = SOURCES[s].y + 26;
              return (
                <motion.path
                  key={i}
                  d={`M 132 ${y1} C 200 ${y1}, 210 ${y2}, 268 ${y2}`}
                  fill="none"
                  stroke={color(REQS[r].state)}
                  strokeWidth={1.6}
                  strokeDasharray={style === 'dashed' ? '5 5' : undefined}
                  initial={reduced ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.85 }}
                  transition={{ duration: 0.9, delay: 0.6 + i * 0.25, ease: 'easeInOut' }}
                />
              );
            })}
          </svg>

          {/* requirements */}
          {REQS.map((r, i) => (
            <motion.div
              key={r.label}
              className="absolute left-0 flex w-[132px] items-center justify-between rounded-xl border bg-white px-3 py-2 shadow-[var(--shadow-card)]"
              style={{ top: r.y - 20, borderColor: r.state === 'claimed' ? '#f3e2c0' : 'var(--color-brand-100)' }}
              initial={reduced ? false : { opacity: 0, x: -14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 + i * 0.08 }}
            >
              <span className="text-[13px] font-medium text-ink">{r.label}</span>
              <span
                className="size-2 rounded-full"
                style={{ background: color(r.state), boxShadow: r.state === 'inferred' ? '0 0 0 3px var(--color-brand-100)' : undefined }}
                title={r.state}
              />
            </motion.div>
          ))}

          {/* evidence sources, lifted in Z */}
          {SOURCES.map((s, i) => (
            <motion.div
              key={s.title}
              className="absolute right-0 w-[248px] rounded-xl border border-line bg-white p-3 shadow-[var(--shadow-card)]"
              style={{ top: s.y, transform: 'translateZ(40px)' }}
              initial={reduced ? false : { opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35 + i * 0.12 }}
            >
              <div className="flex items-center gap-2 text-[12px] text-muted [&_svg]:size-3.5">
                <span className="text-brand-600">{s.icon}</span>
                {s.kind}
              </div>
              <p className="mt-0.5 text-[13.5px] font-medium text-ink">{s.title}</p>
              <p className="truncate text-[12px] text-muted">{s.line}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-500" /> Demonstrated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-3 text-brand-500" /> AI-inferred from a project
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-claim-600" /> Claimed only
          </span>
        </div>
      </div>

      {/* floating certification chip — deepest layer */}
      <motion.div
        className="absolute -bottom-5 -left-4 hidden items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 shadow-[var(--shadow-lift)] sm:flex"
        style={{ transform: 'translateZ(70px)' }}
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.6 }}
      >
        <Award className="size-4 text-brand-600" />
        <span className="text-[12.5px] text-ink">Credential link recorded</span>
        <span className="rounded bg-mist px-1.5 text-[11px] text-muted">not auto-verified</span>
      </motion.div>
    </TiltCard>
  );
}
