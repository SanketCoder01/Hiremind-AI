import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard, BriefcaseBusiness, User, GraduationCap, Wrench, FolderGit2, Briefcase, Award, Link2, SlidersHorizontal, Bell, Settings, LogOut,
  FileUp, ScanSearch, ListChecks, Database, Bot, GitCompareArrows, CalendarClock, History, Building2, Menu, X, MessagesSquare, Radio,
} from 'lucide-react';
import { Logo } from './PublicLayout';
import { useAuth } from '../../lib/auth';
import { useUnreadCount } from '../../lib/hooks';
import { useConfirm } from '../ui/Overlay';
import { Avatar, Spinner } from '../ui/Feedback';
import { cn } from '../../lib/utils';
import type { Role } from '../../lib/types';
import { useRealtimeStatus, useLiveEvent } from '../../lib/realtime';
import { api } from '../../lib/api';
import { DesktopNotifier, DesktopNotifyPrompt } from '../../lib/desktopNotify';
import { SelectionCelebration } from '../SelectionCelebration';

interface Item {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
  badge?: 'notifications' | 'messages';
}

const CANDIDATE_NAV: Item[] = [
  { to: '/candidate', label: 'Overview', icon: <LayoutDashboard />, end: true },
  { to: '/candidate/applications', label: 'My applications', icon: <BriefcaseBusiness /> },
  { to: '/candidate/profile', label: 'My profile', icon: <User /> },
  { to: '/candidate/education', label: 'Education', icon: <GraduationCap /> },
  { to: '/candidate/skills', label: 'Skills', icon: <Wrench /> },
  { to: '/candidate/projects', label: 'Projects', icon: <FolderGit2 /> },
  { to: '/candidate/experience', label: 'Internships & experience', icon: <Briefcase /> },
  { to: '/candidate/certifications', label: 'Certifications', icon: <Award /> },
  { to: '/candidate/links', label: 'Portfolio & links', icon: <Link2 /> },
  { to: '/candidate/preferences', label: 'Preferences', icon: <SlidersHorizontal /> },
  { to: '/candidate/messages', label: 'Messages', icon: <MessagesSquare />, badge: 'messages' },
  { to: '/candidate/notifications', label: 'Notifications', icon: <Bell />, badge: 'notifications' },
  { to: '/candidate/settings', label: 'Account settings', icon: <Settings /> },
];

const RECRUITER_NAV: Item[] = [
  { to: '/recruiter', label: 'Overview', icon: <LayoutDashboard />, end: true },
  { to: '/recruiter/upload', label: 'Upload job description', icon: <FileUp /> },
  { to: '/recruiter/jds', label: 'AI JD analysis', icon: <ScanSearch /> },
  { to: '/recruiter/shortlists', label: 'Candidate shortlists', icon: <ListChecks /> },
  { to: '/recruiter/candidates', label: 'Candidate database', icon: <Database /> },
  { to: '/recruiter/assistant', label: 'AI recruiter assistant', icon: <Bot /> },
  { to: '/recruiter/compare', label: 'Candidate comparison', icon: <GitCompareArrows /> },
  { to: '/recruiter/interviews', label: 'Interview management', icon: <CalendarClock /> },
  { to: '/recruiter/messages', label: 'Messages', icon: <MessagesSquare />, badge: 'messages' },
  { to: '/recruiter/notifications', label: 'Notifications', icon: <Bell />, badge: 'notifications' },
  { to: '/recruiter/activity', label: 'Activity history', icon: <History /> },
  { to: '/recruiter/profile', label: 'Recruiter profile', icon: <Building2 /> },
  { to: '/recruiter/settings', label: 'Settings', icon: <Settings /> },
];

function useMessageUnread(enabled: boolean) {
  const [n, setN] = useState(0);
  const load = () => {
    if (!enabled) return;
    api
      .get<{ unread: number }>('/messages/unread-count')
      .then((r) => setN(r.unread))
      .catch(() => undefined);
  };
  useEffect(() => {
    load();
    window.addEventListener('tl:notifications', load);
    return () => window.removeEventListener('tl:notifications', load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  useLiveEvent(['message', 'message_read'], load, 30000);
  return n;
}

export function RequireRole({ role }: { role: Role }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner />
      </div>
    );
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (user.role !== role) return <Navigate to={user.role === 'recruiter' ? '/recruiter' : '/candidate'} replace />;
  return <DashboardShell role={role} />;
}

function DashboardShell({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount(true);
  const msgUnread = useMessageUnread(true);
  const live = useRealtimeStatus();
  const items = role === 'candidate' ? CANDIDATE_NAV : RECRUITER_NAV;
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const doLogout = async () => {
    if (await confirm({ title: 'Log out?', message: 'You will need to sign in again to access your dashboard.', confirmLabel: 'Log out' })) {
      await logout();
      nav('/login', { replace: true });
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>
      <p className="px-5 pb-2 text-[12px] font-medium text-muted">{role === 'candidate' ? 'Candidate portal' : 'Recruiter portal'}</p>
      <nav className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label={`${role} navigation`}>
        {items.map((it) => {
          const count = it.badge === 'notifications' ? unread : it.badge === 'messages' ? msgUnread : 0;
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                cn('group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition-colors [&_svg]:size-[18px]', isActive ? 'font-medium text-brand-800' : 'text-body hover:bg-mist hover:text-ink')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="sidebar-active" className="absolute inset-0 rounded-xl bg-brand-50" transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }} />}
                  <span className={cn('relative', isActive ? 'text-brand-600' : 'text-muted group-hover:text-ink')}>{it.icon}</span>
                  <span className="relative flex-1 truncate">{it.label}</span>
                  {count > 0 && <span className="relative rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white">{count > 99 ? '99+' : count}</span>}
                </>
              )}
            </NavLink>
          );
        })}
        <button onClick={doLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[14px] text-body hover:bg-miss-50 hover:text-miss-600 [&_svg]:size-[18px]">
          <LogOut className="text-muted" />
          Logout
        </button>
      </nav>
      <div className="border-t border-line p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user?.fullName || '?'} path={user?.avatarPath} size={36} />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium text-ink">{user?.fullName}</p>
            <p className="truncate text-[12px] text-muted">{role === 'recruiter' ? user?.company || 'Recruiter' : user?.email}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-mist/50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] border-r border-line bg-white lg:block">{sidebar}</aside>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="absolute inset-y-0 left-0 w-[280px] bg-white shadow-[var(--shadow-lift)]" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', bounce: 0, duration: 0.35 }}>
              <button onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-lg p-2 hover:bg-mist" aria-label="Close menu">
                <X className="size-4" />
              </button>
              {sidebar}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      <div className="lg:pl-[272px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 hover:bg-mist lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="size-5" />
            </button>
            <span className="hidden text-[13px] text-muted sm:inline">
              {role === 'candidate' ? 'Keep your evidence up to date — recruiters see projects, not just keywords.' : 'AI recommends, you decide. Every match links back to its evidence.'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className={cn('mr-2 hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] sm:inline-flex', live ? 'bg-brand-50 text-brand-700' : 'bg-mist text-muted')} title={live ? 'Connected to Supabase Realtime' : 'Realtime offline — refreshing periodically'}>
              <Radio className="size-3.5" /> {live ? 'Live' : 'Auto-refresh'}
            </span>
            <NavLink to={`/${role}/messages`} className="relative rounded-lg p-2 text-muted hover:bg-mist hover:text-ink" aria-label={`Messages${msgUnread ? `, ${msgUnread} unread` : ''}`}>
              <MessagesSquare className="size-5" />
              {msgUnread > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-brand-500 ring-2 ring-white" />}
            </NavLink>
            <NavLink to={`/${role}/notifications`} className="relative rounded-lg p-2 text-muted hover:bg-mist hover:text-ink" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-miss-600 ring-2 ring-white" />}
            </NavLink>
            <NavLink to={role === 'candidate' ? '/candidate/profile' : '/recruiter/profile'} className="ml-1 rounded-full" aria-label="Your profile">
              <Avatar name={user?.fullName || '?'} path={user?.avatarPath} size={34} />
            </NavLink>
          </div>
        </header>
        {user && !user.emailVerified && <VerifyBanner />}
        <DesktopNotifyPrompt />
        <DesktopNotifier />
        {role === 'candidate' && <SelectionCelebration />}
        <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function VerifyBanner() {
  const { user, resendConfirmation } = useAuth();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  return (
    <div className="border-b border-[#f3e2c0] bg-claim-50 px-4 py-2.5 text-[13.5px] text-claim-600 sm:px-8">
      Please confirm your email address.{' '}
      {state === 'sent' ? (
        'Confirmation email sent — check your inbox.'
      ) : (
        <button
          className="font-medium underline disabled:opacity-60"
          disabled={state === 'sending'}
          onClick={async () => {
            setState('sending');
            try {
              await resendConfirmation(user!.email);
              setState('sent');
            } catch {
              setState('error');
            }
          }}
        >
          {state === 'error' ? 'Could not send — try again' : 'Resend confirmation email'}
        </button>
      )}
    </div>
  );
}
