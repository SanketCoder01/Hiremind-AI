import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, Mail, MapPin, Github, Linkedin, Twitter } from 'lucide-react';
import { Button } from '../ui/Button';
import { useAuth, homeFor } from '../../lib/auth';
import { cn } from '../../lib/utils';
import { ScrollProgress } from '../fx';
import { BackToTop } from '../fx/interactive';

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <Link to="/" className={cn('inline-flex items-center gap-2', className)} aria-label="Hiremind home">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#0b6e5b" />
        <circle cx="14" cy="14" r="6.5" fill="none" stroke="#fff" strokeWidth="2.6" />
        <path d="M19 19l5.5 5.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M11.5 14l1.8 1.8 3.4-3.6" fill="none" stroke="#a7dacb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={cn('font-display text-[19px] font-semibold tracking-tight', light ? 'text-white' : 'text-ink')}>Hiremind</span>
    </Link>
  );
}

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#features', label: 'Features' },
  { to: '/for-candidates', label: 'For candidates' },
  { to: '/for-recruiters', label: 'For recruiters' },
  { to: '/about', label: 'About us' },
  { to: '/contact', label: 'Contact' },
];

function NavItem({ to, label, end, onClick }: { to: string; label: string; end?: boolean; onClick?: () => void }) {
  const { pathname, hash } = useLocation();
  const isHash = to.includes('#');
  const active = isHash ? pathname === '/' && hash === to.slice(1) : end ? pathname === to && !hash : pathname.startsWith(to);
  return isHash ? (
    <Link to={to} onClick={onClick} className={cn('rounded-lg px-3 py-2 text-[14px] transition-colors', active ? 'text-ink' : 'text-muted hover:text-ink')}>
      {label}
    </Link>
  ) : (
    <NavLink to={to} end={end} onClick={onClick} className={cn('rounded-lg px-3 py-2 text-[14px] transition-colors', active ? 'font-medium text-ink' : 'text-muted hover:text-ink')}>
      {label}
    </NavLink>
  );
}

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user } = useAuth();
  const { pathname } = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={cn('sticky top-0 z-50 transition-[background,box-shadow,border] duration-300', scrolled ? 'border-b border-line bg-white/85 backdrop-blur-md' : 'border-b border-transparent bg-white')}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <NavItem key={n.to} {...n} />
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <Button to={homeFor(user.role)}>Open dashboard</Button>
          ) : (
            <>
              <Button variant="ghost" to="/login">
                Log in
              </Button>
              <Button to="/register">Get started</Button>
            </>
          )}
        </div>
        <button className="rounded-lg p-2 text-ink hover:bg-mist lg:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-line bg-white lg:hidden" aria-label="Mobile">
            <div className="flex flex-col px-4 py-3">
              {NAV.map((n) => (
                <NavItem key={n.to} {...n} onClick={() => setOpen(false)} />
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
                {user ? (
                  <Button className="col-span-2" to={homeFor(user.role)}>
                    Open dashboard
                  </Button>
                ) : (
                  <>
                    <Button variant="secondary" to="/login">
                      Log in
                    </Button>
                    <Button to="/register">Get started</Button>
                  </>
                )}
              </div>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

export function Footer() {
  const col = (title: string, links: [string, string][]) => (
    <div>
      <h3 className="font-sans text-[13px] font-semibold text-ink">{title}</h3>
      <ul className="mt-3 space-y-2">
        {links.map(([label, to]) => (
          <li key={label}>
            <Link to={to} className="text-[14px] text-muted hover:text-brand-700">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <footer className="border-t border-line bg-mist/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-[14px] text-muted">An evidence-grounded recruitment platform. Recruiters upload a job description; Hiremind finds candidates whose projects and internships prove the skills.</p>
          <div className="mt-5 flex gap-2">
            {[
              { icon: <Linkedin className="size-4" />, label: 'LinkedIn', href: 'https://www.linkedin.com' },
              { icon: <Twitter className="size-4" />, label: 'X (Twitter)', href: 'https://x.com' },
              { icon: <Github className="size-4" />, label: 'GitHub', href: 'https://github.com' },
            ].map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} className="flex size-9 items-center justify-center rounded-lg border border-line bg-white text-muted hover:text-brand-700">
                {s.icon}
              </a>
            ))}
          </div>
        </div>
        {col('Quick links', [
          ['Home', '/'],
          ['How it works', '/#how-it-works'],
          ['Features', '/#features'],
          ['About us', '/about'],
        ])}
        {col('Candidates', [
          ['Why Hiremind', '/for-candidates'],
          ['Create your profile', '/register/candidate'],
          ['Log in', '/login'],
        ])}
        {col('Recruiters', [
          ['How matching works', '/for-recruiters'],
          ['Recruiter sign-up', '/register/recruiter'],
          ['Privacy policy', '/privacy'],
          ['Terms and conditions', '/terms'],
        ])}
        <div>
          <h3 className="font-sans text-[13px] font-semibold text-ink">Contact</h3>
          <ul className="mt-3 space-y-2.5 text-[14px] text-muted">
            <li className="flex gap-2">
              <Mail className="mt-0.5 size-4 shrink-0" /> support@hiremind.app
            </li>
            <li className="flex gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0" /> Pune, Maharashtra, India
            </li>
            <li>
              <Link to="/contact" className="font-medium text-brand-700 hover:underline">
                Send us a message
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-[13px] text-muted sm:px-6">
          <p>© {new Date().getFullYear()} Hiremind. All rights reserved.</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function PublicLayout() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 60);
    } else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-white focus:p-3">
        Skip to content
      </a>
      <ScrollProgress />
      <PublicHeader />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <BackToTop />
    </div>
  );
}
