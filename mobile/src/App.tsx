import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { AuthProvider, useAuth } from './lib/auth';
import { RealtimeProvider } from './lib/realtime';
import { NavProvider } from './lib/nav';
import { FeedbackProvider } from './ui/Sheet';
import { Button } from './ui/core';
import { AppMark, Wordmark } from './ui/Brand';
import { API_BASE } from './lib/env';
import { authScreens, hasOnboarded } from './screens/auth/Auth';
import { candidateScreens } from './screens/candidate';
import { recruiterScreens } from './screens/recruiter';
import { NotificationBridge } from './screens/common/NotificationBridge';

export default function App() {
  return (
    <FeedbackProvider>
      <AuthProvider>
        <RealtimeProvider>
          <Root />
        </RealtimeProvider>
      </AuthProvider>
    </FeedbackProvider>
  );
}

function Root() {
  const { user, loading, offline, retry } = useAuth();
  // Keep the animated splash up for a moment on launch, even when the session loads instantly.
  const [minSplash, setMinSplash] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setMinSplash(false), 1500);
    return () => clearTimeout(t);
  }, []);
  const showSplash = loading || minSplash;

  let content;
  if (showSplash) content = null;
  else if (offline && !user) content = <Offline message={offline} onRetry={retry} />;
  else if (!user) content = <NavProvider key="auth" screens={authScreens} rootName={hasOnboarded() ? 'welcome' : 'onboarding'} initialTab="" />;
  else if (user.role === 'recruiter') content = (
      <NavProvider key={`r-${user.id}`} screens={recruiterScreens} rootName="tabs" initialTab="home">
        <NotificationBridge />
      </NavProvider>
    );
  else
    content = (
      <NavProvider key={`c-${user.id}`} screens={candidateScreens} rootName="tabs" initialTab="home">
        <NotificationBridge />
      </NavProvider>
    );

  return (
    <div className="relative h-full w-full">
      {content}
      <AnimatePresence>{showSplash && <Splash key="splash" />}</AnimatePresence>
    </div>
  );
}

function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, []);
  return (
    <motion.div className="absolute inset-0 z-[300] flex flex-col items-center justify-center bg-white" exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.35 }}>
      <motion.div initial={{ scale: 0.7, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} className="overflow-hidden rounded-[28px] shadow-[0_20px_50px_-15px_rgba(23,103,240,.55)]">
        <AppMark size={104} animate />
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.5 }} className="mt-7">
        <Wordmark size={34} tagline />
      </motion.div>
      {slow && (
        <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="absolute bottom-[calc(max(env(safe-area-inset-bottom),28px)+28px)] px-8 text-center text-[13px] text-muted">
          Waking up the server… this can take up to a minute the first time.
        </motion.p>
      )}
      <motion.div className="absolute bottom-[max(env(safe-area-inset-bottom),28px)] flex gap-1.5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="size-2 rounded-full bg-blue" animate={{ opacity: [0.25, 1, 0.25], y: [0, -4, 0] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
        ))}
      </motion.div>
    </motion.div>
  );
}

function Offline({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center">
      <div className="floaty mb-6 flex size-24 items-center justify-center rounded-[32px] bg-gradient-to-br from-blue-50 to-violet-50 text-blue">
        <WifiOff className="size-11" />
      </div>
      <h1 className="text-[22px] font-bold text-ink">Can't connect</h1>
      <p className="mt-2 max-w-[300px] text-[14.5px] leading-relaxed text-muted">{message}</p>
      <p className="mt-3 rounded-xl bg-soft px-3 py-2 font-mono text-[12px] text-body">Server: {API_BASE || '(not set — create mobile/.env)'}</p>
      <Button className="mt-7" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
