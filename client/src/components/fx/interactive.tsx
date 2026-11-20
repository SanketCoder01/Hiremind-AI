/**
 * Interaction & scroll effects in the style of ReactBits / MotionSites, written in-house with
 * plain React + CSS + canvas (no extra dependencies). All respect prefers-reduced-motion.
 *
 *  ClickSpark      – brand-green sparks wherever you click (site-wide)
 *  ScrollReveal    – words brighten one by one as a heading scrolls into view
 *  ScrollVelocity  – skill marquee whose speed follows your scroll speed
 *  RotatingText    – cycles through words with a vertical slide
 *  StarBorder      – travelling light around a CTA border
 *  GlareCard       – glossy glare sweep on hover
 *  BentoCard       – spotlight + border glow following the cursor
 *  CardSwap        – 3D stack of cards that swap automatically (pauses on hover)
 *  StickySteps     – pinned visual that changes as each step scrolls past
 *  Confetti        – celebratory burst (fire with `celebrate()`)
 *  BackToTop       – scroll progress ring that scrolls back to the top
 *  InView          – fade/slide children in when they enter the viewport
 */
import { Children, useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { cn } from '../../lib/utils';

const prefersReduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function useInView<T extends Element>(opts: IntersectionObserverInit = { threshold: 0.2 }, once = true) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return setInView(true);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setInView(true);
        if (once) io.disconnect();
      } else if (!once) setInView(false);
    }, opts);
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [ref, inView] as const;
}

// ---------------------------------------------------------------- ClickSpark
export function ClickSpark({ color = '#12866f', count = 8, radius = 28 }: { color?: string; count?: number; radius?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (prefersReduced()) return;
    const c = ref.current!;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const sparks: { x: number; y: number; a: number; t: number }[] = [];
    let raf = 0;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const draw = (now: number) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        const p = (now - s.t) / 420;
        if (p >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const e = 1 - Math.pow(1 - p, 3);
        const d = e * radius;
        const len = 12 * (1 - e);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x + d * Math.cos(s.a), s.y + d * Math.sin(s.a));
        ctx.lineTo(s.x + (d + len) * Math.cos(s.a), s.y + (d + len) * Math.sin(s.a));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      raf = sparks.length ? requestAnimationFrame(draw) : 0;
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const t = performance.now();
      for (let i = 0; i < count; i++) sparks.push({ x: e.clientX, y: e.clientY, a: (2 * Math.PI * i) / count, t });
      if (!raf) raf = requestAnimationFrame(draw);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', size);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', size);
      cancelAnimationFrame(raf);
    };
  }, [color, count, radius]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[100] h-screen w-screen" />;
}

// ---------------------------------------------------------------- ScrollReveal
export function ScrollReveal({ text, className, as: Tag = 'h2' }: { text: string; className?: string; as?: 'h2' | 'h3' | 'p' }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [progress, setProgress] = useState(prefersReduced() ? 1 : 0);
  useEffect(() => {
    if (prefersReduced()) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const start = innerHeight * 0.92;
        const end = innerHeight * 0.45;
        setProgress(Math.max(0, Math.min(1, (start - r.top) / (start - end))));
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);
  const words = text.split(' ');
  return (
    <Tag ref={ref as any} className={className} aria-label={text}>
      {words.map((w, i) => {
        const local = Math.max(0, Math.min(1, progress * (words.length + 3) - i));
        return (
          <span key={i} aria-hidden className="inline-block transition-[opacity,filter,transform] duration-200" style={{ opacity: 0.18 + 0.82 * local, filter: `blur(${(1 - local) * 3}px)`, transform: `translateY(${(1 - local) * 6}px)` }}>
            {w}
            {i < words.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </Tag>
  );
}

// ---------------------------------------------------------------- ScrollVelocity
export function ScrollVelocity({ items, baseSpeed = 40, reverse = false, className }: { items: ReactNode[]; baseSpeed?: number; reverse?: boolean; className?: string }) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = track.current;
    if (!el || prefersReduced()) return;
    let x = 0;
    let last = performance.now();
    let lastY = scrollY;
    let boost = 0;
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      const dy = scrollY - lastY;
      lastY = scrollY;
      boost = boost * 0.9 + Math.min(40, Math.abs(dy)) * 0.6;
      const dir = (reverse ? -1 : 1) * (dy < -1 ? -1 : 1);
      x -= dir * (baseSpeed + boost * 12) * dt;
      const half = el.scrollWidth / 2;
      if (half > 0) {
        if (x <= -half) x += half;
        if (x > 0) x -= half;
      }
      el.style.transform = `translate3d(${x}px,0,0) skewX(${Math.max(-8, Math.min(8, -dy * 0.25))}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [baseSpeed, reverse]);
  return (
    <div className={cn('relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]', className)}>
      <div ref={track} className="flex w-max gap-3 will-change-transform">
        {[...items, ...items].map((it, i) => (
          <div key={i} aria-hidden={i >= items.length} className="shrink-0">
            {it}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- RotatingText
export function RotatingText({ words, interval = 2200, className }: { words: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (prefersReduced()) return;
    const t = setInterval(() => setI((x) => (x + 1) % words.length), interval);
    return () => clearInterval(t);
  }, [words.length, interval]);
  return (
    <span className={cn('relative inline-flex overflow-hidden align-bottom', className)} aria-live="polite">
      <span key={i} className="tl-rotate-in inline-block whitespace-nowrap">
        {words[i]}
      </span>
    </span>
  );
}

// ---------------------------------------------------------------- StarBorder
export function StarBorder({ children, className, speed = '4s' }: { children: ReactNode; className?: string; speed?: string }) {
  return (
    <span className={cn('tl-star-border relative inline-flex rounded-xl p-[1.5px]', className)} style={{ '--tl-speed': speed } as CSSProperties}>
      <span className="relative z-10 inline-flex rounded-[10.5px]">{children}</span>
    </span>
  );
}

// ---------------------------------------------------------------- GlareCard
export function GlareCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('tl-glare relative overflow-hidden', className)}>{children}</div>;
}

// ---------------------------------------------------------------- BentoCard
export function BentoCard({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: RPointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    ref.current!.style.setProperty('--mx', `${e.clientX - r.left}px`);
    ref.current!.style.setProperty('--my', `${e.clientY - r.top}px`);
    ref.current!.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -4}deg`);
    ref.current!.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 4}deg`);
  };
  return (
    <div ref={ref} onPointerMove={onMove} className={cn('tl-bento group relative', className)}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- CardSwap
export function CardSwap({ children, interval = 3200, className }: { children: ReactNode; interval?: number; className?: string }) {
  const cards = Children.toArray(children);
  const [order, setOrder] = useState(cards.map((_, i) => i));
  const paused = useRef(false);
  useEffect(() => {
    if (prefersReduced() || cards.length < 2) return;
    const t = setInterval(() => {
      if (!paused.current) setOrder((o) => [...o.slice(1), o[0]]);
    }, interval);
    return () => clearInterval(t);
  }, [cards.length, interval]);
  return (
    <div className={cn('relative [perspective:1200px]', className)} onPointerEnter={() => (paused.current = true)} onPointerLeave={() => (paused.current = false)}>
      {cards.map((card, i) => {
        const pos = order.indexOf(i);
        const style: CSSProperties = {
          transform: `translate3d(${pos * 34}px, ${-pos * 30}px, ${-pos * 90}px) rotateY(-12deg) skewY(2deg)`,
          zIndex: cards.length - pos,
          opacity: pos > 2 ? 0 : 1 - pos * 0.12,
          transition: 'transform 900ms cubic-bezier(.22,1,.36,1), opacity 600ms ease',
        };
        return (
          <div key={i} className="absolute inset-0 [transform-style:preserve-3d]" style={style} aria-hidden={pos !== 0}>
            {card}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- StickySteps
export function StickySteps({ steps, renderVisual }: { steps: { title: string; text: string; icon?: ReactNode }[]; renderVisual: (active: number) => ReactNode }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [steps.length]);
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      <ol className="relative space-y-8 lg:space-y-[28vh] lg:py-[18vh]">
        <span aria-hidden className="absolute bottom-0 left-[19px] top-0 w-px bg-line" />
        <span aria-hidden className="absolute left-[19px] top-0 w-px origin-top bg-brand-500 transition-[height] duration-500" style={{ height: `${((active + 1) / steps.length) * 100}%` }} />
        {steps.map((s, i) => (
          <li key={s.title} ref={(el) => (refs.current[i] = el)} data-i={i} className={cn('relative flex gap-5 transition-opacity duration-500', i === active ? 'opacity-100' : 'opacity-45')}>
            <span className={cn('relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border font-display text-[15px] font-semibold transition-colors duration-500', i <= active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-muted')}>{i + 1}</span>
            <div>
              <h3 className="text-[22px] font-semibold">{s.title}</h3>
              <p className="mt-1.5 max-w-md text-[15px] text-muted">{s.text}</p>
              <div className="mt-5 lg:hidden">{renderVisual(i)}</div>
            </div>
          </li>
        ))}
      </ol>
      <div className="hidden lg:block">
        <div className="sticky top-[18vh]">
          <div key={active} className="tl-step-in">
            {renderVisual(active)}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Confetti
export function celebrate(opts: { x?: number; y?: number } = {}) {
  if (prefersReduced() || typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  c.setAttribute('aria-hidden', 'true');
  Object.assign(c.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: '120' });
  document.body.appendChild(c);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  const ctx = c.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const colors = ['#0b6e5b', '#12866f', '#32a084', '#a7dacb', '#13231e', '#e9c46a'];
  const ox = opts.x ?? innerWidth / 2;
  const oy = opts.y ?? innerHeight / 3;
  const parts = Array.from({ length: 140 }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 4 + Math.random() * 9;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, s: 4 + Math.random() * 5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, c: colors[(Math.random() * colors.length) | 0] };
  });
  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t / 2200);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (t < 2200) requestAnimationFrame(frame);
    else c.remove();
  };
  requestAnimationFrame(frame);
}

/** A bigger celebration: a centre burst followed by bursts from both sides. */
export function celebrateBig() {
  if (prefersReduced() || typeof window === 'undefined') return;
  celebrate();
  const shots: [number, number, number][] = [
    [0.08, 0.75, 350], [0.92, 0.75, 350], [0.25, 0.3, 800], [0.75, 0.3, 800], [0.1, 0.6, 1300], [0.9, 0.6, 1300], [0.5, 0.25, 1700],
  ];
  for (const [x, y, t] of shots) setTimeout(() => celebrate({ x: innerWidth * x, y: innerHeight * y }), t);
}

// ---------------------------------------------------------------- BackToTop
export function BackToTop() {
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      setP(h > 0 ? scrollY / h : 0);
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: prefersReduced() ? 'auto' : 'smooth' })}
      className={cn('fixed bottom-5 right-5 z-[60] flex size-12 items-center justify-center rounded-full bg-white shadow-[var(--shadow-lift)] ring-1 ring-line transition-all duration-300 hover:-translate-y-0.5', p > 0.08 ? 'opacity-100' : 'pointer-events-none translate-y-3 opacity-0')}
    >
      <svg width="44" height="44" className="absolute -rotate-90" aria-hidden>
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--color-mist-2)" strokeWidth="2.5" />
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--color-brand-500)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} />
      </svg>
      <svg viewBox="0 0 24 24" className="relative size-4 text-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
    </button>
  );
}

// ---------------------------------------------------------------- InView
export function InView({ children, className, delay = 0, from = 'up' }: { children: ReactNode; className?: string; delay?: number; from?: 'up' | 'left' | 'right' | 'scale' }) {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  return (
    <div ref={ref} className={cn('tl-inview', `tl-from-${from}`, inView && 'is-in', className)} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** Number that counts up when visible (dependency-free). */
export function Ticker({ value, className }: { value: number; className?: string }) {
  const [ref, inView] = useInView<HTMLSpanElement>({ threshold: 0.4 });
  const [v, setV] = useState(0);
  const run = useCallback(() => {
    if (prefersReduced()) return setV(value);
    const start = performance.now();
    const from = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1400);
      setV(Math.round(from + (value - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value]);
  useEffect(() => {
    if (inView) run();
  }, [inView, run]);
  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {v.toLocaleString('en-IN')}
    </span>
  );
}

// ---------------------------------------------------------------- SmoothScroll
/**
 * Lenis-style inertial smooth scrolling for mouse wheels (desktop only). Touch devices,
 * keyboard, scrollbar dragging, inner scroll areas and open dialogs keep native behaviour.
 */
export function SmoothScroll({ ease = 0.11 }: { ease?: number }) {
  useEffect(() => {
    if (prefersReduced() || window.matchMedia?.('(pointer: coarse)').matches) return;
    let target = window.scrollY;
    let current = window.scrollY;
    let running = false;
    let raf = 0;
    const max = () => document.documentElement.scrollHeight - window.innerHeight;
    const nestedScrollable = (start: EventTarget | null, dy: number) => {
      let el = start as HTMLElement | null;
      while (el && el !== document.body && el !== document.documentElement) {
        const s = getComputedStyle(el);
        if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          const atTop = el.scrollTop <= 0;
          const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
          if ((dy < 0 && !atTop) || (dy > 0 && !atBottom)) return true;
        }
        el = el.parentElement;
      }
      return false;
    };
    const tick = () => {
      current += (target - current) * ease;
      if (Math.abs(target - current) < 0.5) {
        current = target;
        running = false;
      }
      window.scrollTo({ top: current, behavior: 'instant' as ScrollBehavior });
      if (running) raf = requestAnimationFrame(tick);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (document.body.style.overflow === 'hidden' || nestedScrollable(e.target, e.deltaY)) return;
      e.preventDefault();
      if (!running) target = current = window.scrollY;
      const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      target = Math.max(0, Math.min(max(), target + delta));
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };
    const onScroll = () => {
      if (!running) target = current = window.scrollY;
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [ease]);
  return null;
}

// ---------------------------------------------------------------- FloatingSkills
const FLOAT_SKILLS = ['React', 'Python', 'AWS', 'Docker', 'SQL', 'Node.js', 'Java', 'Machine Learning', 'TypeScript', 'Spring Boot', 'Kubernetes', 'Data Analysis', 'Django', 'Power BI', 'Next.js', 'MongoDB', 'NLP', 'Flutter', 'PostgreSQL', 'Git'];

/** Skill chips that drift from right to left across a section, each bobbing gently. */
export function FloatingSkills({ lanes = [6, 16, 84, 93], className, skills = FLOAT_SKILLS }: { lanes?: number[]; className?: string; skills?: string[] }) {
  const chips = skills.map((s, i) => {
    const lane = lanes[i % lanes.length];
    const dur = 26 + ((i * 7) % 18);
    return { s, top: lane + ((i * 13) % 5) - 2, dur, delay: -((i * 37) % dur), scale: 0.85 + ((i * 3) % 4) * 0.08, bob: 3 + (i % 3) };
  });
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]', className)}>
      {chips.map((c) => (
        <span key={c.s} className="tl-drift absolute left-0" style={{ top: `${c.top}%`, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
          <span className="tl-bob inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-white/90 px-3 py-1.5 text-[13px] font-medium text-brand-800 shadow-[var(--shadow-card)]" style={{ transform: `scale(${c.scale})`, animationDuration: `${c.bob}s` }}>
            <span className="size-1.5 rounded-full bg-brand-400" />
            {c.s}
          </span>
        </span>
      ))}
    </div>
  );
}
