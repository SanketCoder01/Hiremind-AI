/**
 * Candidate side: the moment a recruiter marks the candidate "Selected", a celebration appears on
 * whatever page they have open (live via Supabase Realtime), with confetti and a card naming the role,
 * company and recruiter. Each selection is celebrated once per browser.
 */
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { PartyPopper, X } from 'lucide-react';
import { Button } from './ui/Button';
import { celebrateBig } from './fx/interactive';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLiveEvent } from '../lib/realtime';

interface App {
  id: string;
  jobTitle: string;
  company: string | null;
  recruiter: { name: string };
  status: string;
}

const key = (id: string) => `tl-cel-${id}`;
const seen = (id: string) => {
  try {
    return !!localStorage.getItem(key(id)) || !!sessionStorage.getItem(key(id));
  } catch {
    return false;
  }
};
const markSeen = (id: string) => {
  try {
    localStorage.setItem(key(id), '1');
  } catch {
    /* storage unavailable */
  }
};

export function SelectionCelebration() {
  const { user } = useAuth();
  const [app, setApp] = useState<App | null>(null);
  const nav = useNavigate();

  const check = useCallback(async () => {
    if (user?.role !== 'candidate') return;
    try {
      const { applications } = await api.get<{ applications: App[] }>('/candidate/applications');
      const sel = applications.find((a) => a.status === 'selected' && !seen(a.id));
      if (sel) {
        markSeen(sel.id);
        setApp(sel);
      }
    } catch {
      /* try again on the next live event */
    }
  }, [user?.role]);

  useEffect(() => {
    check();
  }, [check]);
  useLiveEvent(['notification'], () => check());

  useEffect(() => {
    if (!app) return;
    celebrateBig();
    const again = setTimeout(celebrateBig, 2600);
    return () => clearTimeout(again);
  }, [app]);

  const close = () => setApp(null);
  useEffect(() => {
    if (!app) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app]);

  return (
    <AnimatePresence>
      {app && (
        <motion.div className="fixed inset-0 z-[110] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hm-selected-title"
            className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white p-8 text-center shadow-2xl"
            initial={{ scale: 0.6, y: 40, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:bg-mist hover:text-ink" aria-label="Close" onClick={close}>
              <X className="size-4" />
            </button>
            <motion.span
              className="mx-auto flex size-20 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg"
              initial={{ rotate: -30, scale: 0 }}
              animate={{ rotate: [0, -12, 12, -6, 0], scale: [0, 1.25, 1] }}
              transition={{ duration: 1.1, delay: 0.15 }}
            >
              <PartyPopper className="size-10" />
            </motion.span>
            <motion.h2 id="hm-selected-title" className="mt-5 font-display text-[28px] font-semibold leading-tight text-ink" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }}>
              Congratulations, you’re selected!
            </motion.h2>
            <motion.p className="mt-2 text-[15px] text-body" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
              {app.recruiter.name}
              {app.company ? ` at ${app.company}` : ''} selected you for the <span className="font-semibold text-ink">{app.jobTitle}</span> role.
            </motion.p>
            <motion.p className="mt-1 text-[13.5px] text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.65 }}>
              The recruiter will contact you about next steps.
            </motion.p>
            <motion.div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.8 }}>
              <Button
                onClick={() => {
                  close();
                  nav(`/candidate/applications/${app.id}`);
                }}
              >
                View details
              </Button>
              <Button variant="secondary" onClick={close}>
                Close
              </Button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
