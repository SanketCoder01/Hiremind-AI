/**
 * Motion & interaction primitives in the spirit of ReactBits / MotionSites,
 * implemented in-house with Framer Motion. All respect prefers-reduced-motion.
 *
 *  SplitText     – staggered word reveal for headlines
 *  BlurText      – blur-to-sharp text entrance
 *  ShinyText     – subtle light sweep across text
 *  CountUp       – animated statistics when scrolled into view
 *  SpotlightCard – cursor-following highlight on cards
 *  TiltCard      – 3D perspective tilt on pointer move
 *  Magnetic      – magnetic pull for primary CTAs
 *  AnimatedList  – staggered list entrance
 *  Reveal        – scroll-triggered entrance for a section
 *  DotField      – canvas dot grid that reacts to the cursor
 *  PageTransition / ScrollProgress
 */
import { Children, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { animate, motion, useInView, useMotionValue, useScroll, useSpring, useTransform, type Variants } from 'framer-motion';
import { useReduced } from '../../lib/hooks';
import { cn } from '../../lib/utils';

const EASE = [0.22, 1, 0.36, 1] as const;

export function SplitText({ text, className, delay = 0, as: As = 'h1' }: { text: string; className?: string; delay?: number; as?: 'h1' | 'h2' | 'h3' | 'p' | 'span' }) {
  const reduced = useReduced();
  const words = text.split(' ');
  const MotionTag = motion[As] as typeof motion.h1;
  return (
    <MotionTag className={className} aria-label={text} initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: reduced ? 0 : 0.06, delayChildren: delay } } }}>
      {words.map((w, i) => (
        <span key={i} className="inline-block overflow-hidden pb-[0.08em] align-bottom" aria-hidden>
          <motion.span
            className="inline-block"
            variants={{ hidden: { y: reduced ? 0 : '105%', opacity: reduced ? 0 : 1 }, show: { y: 0, opacity: 1, transition: { duration: 0.7, ease: EASE } } }}
          >
            {w}
            {i < words.length - 1 ? ' ' : ''}
          </motion.span>
        </span>
      ))}
    </MotionTag>
  );
}

export function BlurText({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const reduced = useReduced();
  return (
    <motion.p className={className} initial={reduced ? { opacity: 0 } : { opacity: 0, filter: 'blur(8px)', y: 6 }} animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }} transition={{ duration: 0.8, delay, ease: EASE }}>
      {text}
    </motion.p>
  );
}

export function ShinyText({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('tl-shiny', className)}>{children}</span>;
}

export function CountUp({ to, duration = 1.6, className, suffix = '', format = true }: { to: number; duration?: number; className?: string; suffix?: string; format?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const reduced = useReduced();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduced) return setV(to);
    const c = animate(0, to, { duration, ease: EASE, onUpdate: (x) => setV(x) });
    return () => c.stop();
  }, [inView, to, duration, reduced]);
  const shown = Math.round(v);
  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {format ? shown.toLocaleString('en-IN') : shown}
      {suffix}
    </span>
  );
}

export function SpotlightCard({ children, className, color = 'rgb(18 134 111 / 0.10)' }: { children: ReactNode; className?: string; color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, on: false });
  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        setPos({ x: e.clientX - r.left, y: e.clientY - r.top, on: true });
      }}
      onPointerLeave={() => setPos((p) => ({ ...p, on: false }))}
      className={cn('relative overflow-hidden', className)}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{ opacity: pos.on ? 1 : 0, background: `radial-gradient(420px circle at ${pos.x}px ${pos.y}px, ${color}, transparent 60%)` }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

export function TiltCard({ children, className, max = 10, style }: { children: ReactNode; className?: string; max?: number; style?: CSSProperties }) {
  const reduced = useReduced();
  const rx = useSpring(0, { stiffness: 150, damping: 18 });
  const ry = useSpring(0, { stiffness: 150, damping: 18 });
  return (
    <motion.div
      className={className}
      style={{ ...style, rotateX: rx, rotateY: ry, transformStyle: 'preserve-3d', transformPerspective: 1100 }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        ry.set(((e.clientX - r.left) / r.width - 0.5) * max * 2);
        rx.set(-((e.clientY - r.top) / r.height - 0.5) * max * 2);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

export function Magnetic({ children, strength = 0.25, className }: { children: ReactNode; strength?: number; className?: string }) {
  const reduced = useReduced();
  const x = useSpring(0, { stiffness: 220, damping: 15 });
  const y = useSpring(0, { stiffness: 220, damping: 15 });
  return (
    <motion.div
      className={cn('inline-block', className)}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left - r.width / 2) * strength);
        y.set((e.clientY - r.top - r.height / 2) * strength);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

const listVariants: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const itemVariants: Variants = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } } };

export function AnimatedList({ children, className, as = 'ul' }: { children: ReactNode; className?: string; as?: 'ul' | 'ol' | 'div' }) {
  const reduced = useReduced();
  const Tag = motion[as] as typeof motion.ul;
  const Item = (as === 'div' ? motion.div : motion.li) as typeof motion.li;
  return (
    <Tag className={className} variants={reduced ? undefined : listVariants} initial="hidden" animate="show">
      {Children.map(children, (child, i) =>
        child == null ? null : (
          <Item key={i} variants={reduced ? undefined : itemVariants} className="list-none">
            {child}
          </Item>
        )
      )}
    </Tag>
  );
}

export function Reveal({ children, className, delay = 0, y = 18 }: { children: ReactNode; className?: string; delay?: number; y?: number }) {
  const reduced = useReduced();
  return (
    <motion.div className={className} initial={reduced ? false : { opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.7, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/** Canvas dot grid; dots near the cursor brighten into the brand colour. */
export function DotField({ className, gap = 26 }: { className?: string; gap?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReduced();
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let w = 0,
      h = 0,
      raf = 0;
    const mouse = { x: -999, y: -999 };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (let x = gap / 2; x < w; x += gap)
        for (let y = gap / 2; y < h; y += gap) {
          const d = Math.hypot(x - mouse.x, y - mouse.y);
          const t = Math.max(0, 1 - d / 180);
          ctx.fillStyle = t > 0 ? `rgba(18,134,111,${0.18 + t * 0.6})` : 'rgba(19,35,30,0.10)';
          ctx.beginPath();
          ctx.arc(x, y, 1 + t * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
    };
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      if (!reduced) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(draw);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener('pointermove', onMove);
    return () => {
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
    };
  }, [gap, reduced]);
  return <canvas ref={ref} aria-hidden className={cn('pointer-events-none h-full w-full', className)} />;
}

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReduced();
  return (
    <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
      {children}
    </motion.div>
  );
}

export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  return <motion.div aria-hidden className="fixed inset-x-0 top-0 z-[70] h-[2px] origin-left bg-brand-500" style={{ scaleX }} />;
}

/** Parallax helper for decorative layers. */
export function useParallax(range = 60) {
  const { scrollY } = useScroll();
  return useTransform(scrollY, [0, 800], [0, range]);
}

export { useMotionValue };
