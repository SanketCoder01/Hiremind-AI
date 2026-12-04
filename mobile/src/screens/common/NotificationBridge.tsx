/**
 * Connects live updates to phone notifications, handles taps on notifications, and asks once
 * (with a friendly sheet) for permission to send them.
 */
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, Calendar, MessageCircle, Trophy } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useNav } from '../../lib/nav';
import { useLive } from '../../lib/realtime';
import { refreshBadges } from '../../lib/hooks';
import { isNative } from '../../lib/env';
import { FCM, getPermission, idFor, initNotifications, registerPush, requestPermission, showLocal } from '../../lib/notify';
import type { Notification } from '../../lib/types';
import { Button } from '../../ui/core';
import { Sheet, useToast } from '../../ui/Sheet';

const ASKED = 'hiremind-notif-asked';

export function NotificationBridge() {
  const { user } = useAuth();
  const nav = useNav();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const seen = useRef<Set<string>>(new Set());
  const navRef = useRef(nav);
  navRef.current = nav;

  const open = (d: Record<string, any>) => {
    const n = navRef.current;
    if (d.conversationId) n.push('thread', { id: d.conversationId });
    else if (d.matchId) n.push(user?.role === 'recruiter' ? 'match' : 'application', { id: d.matchId });
    else n.push('notifications');
  };

  // Listeners + register this phone on every launch (refreshes the push token).
  useEffect(() => {
    if (!user) return;
    initNotifications({
      onOpen: open,
      // Push while the app is open: the live update already shows it, so only refresh the badges.
      onForeground: () => refreshBadges(),
    });
    getPermission().then((p) => {
      if (p === 'granted') registerPush();
      else if (p === 'prompt' && isNative) {
        let asked = false;
        try {
          asked = localStorage.getItem(`${ASKED}-${user.id}`) === '1';
        } catch {
          /* ignore */
        }
        if (!asked) setTimeout(() => setAsk(true), 3500);
      }
    });
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Decide how to show something new: a system popup (status bar, heads-up, lock screen) when allowed,
  // otherwise an in-app banner. With Firebase on and the app in the background, the server's push shows it.
  const present = async (title: string, body: string, data: Record<string, any>, key: string) => {
    const hidden = document.visibilityState === 'hidden';
    const perm = await getPermission();
    if (perm === 'granted') {
      if (hidden && FCM) return;
      await showLocal(title, body, data, idFor(key));
    } else if (!hidden) toast.info(title, body);
    refreshBadges();
  };

  // Shortlisted, status changes, interviews… (messages are handled below, one popup per chat).
  useLive(['notification'], async () => {
    try {
      const r = await api.get<{ notifications: Notification[] }>('/notifications?unread=1');
      const fresh = r.notifications.filter((n) => !seen.current.has(n.id) && Date.now() - new Date(n.createdAt).getTime() < 120000);
      fresh.forEach((n) => seen.current.add(n.id));
      for (const n of fresh.slice(0, 3).reverse()) {
        if (n.data?.conversationId) continue;
        await present(n.title, n.body, n.data || {}, `n-${n.id}`);
      }
    } catch {
      /* ignore */
    }
  }, 60000);

  // Every new chat message (like WhatsApp): one popup per conversation, replaced by the newest message.
  const lastMsg = useRef<Record<string, string>>({});
  useLive(['message'], async (p) => {
    const convId = typeof p.conversationId === 'string' ? p.conversationId : '';
    if (!convId) return;
    const top = navRef.current.stack[navRef.current.stack.length - 1];
    if (top?.name === 'thread' && top.params.id === convId && document.visibilityState === 'visible') return;
    try {
      const r = await api.get<{ conversations: { id: string; other: { name: string; company?: string | null }; lastMessage: { body: string; mine: boolean } | null; unread: number; lastMessageAt: string }[] }>('/messages/conversations');
      const c = r.conversations.find((x) => x.id === convId);
      if (!c?.lastMessage || c.lastMessage.mine || !c.unread) return;
      if (lastMsg.current[convId] === c.lastMessageAt) return;
      lastMsg.current[convId] = c.lastMessageAt;
      const title = c.unread > 1 ? `${c.other.name} (${c.unread} new messages)` : c.other.name;
      await present(title, c.lastMessage.body, { conversationId: convId }, `c-${convId}`);
    } catch {
      /* ignore */
    }
  }, 60000);

  // Remember notifications that already existed when the app opened.
  useEffect(() => {
    if (!user) return;
    api
      .get<{ notifications: Notification[] }>('/notifications?unread=1')
      .then((r) => r.notifications.forEach((n) => seen.current.add(n.id)))
      .catch(() => undefined);
  }, [user?.id]);

  const done = () => {
    try {
      if (user) localStorage.setItem(`${ASKED}-${user.id}`, '1');
    } catch {
      /* ignore */
    }
    setAsk(false);
  };
  const allow = async () => {
    const p = await requestPermission();
    done();
    if (p === 'granted') toast.success('Notifications are on', "You'll hear about interviews, shortlists and messages right away.");
    else if (p === 'denied') toast.info('Notifications are off', 'You can turn them on later in Settings.');
  };

  const items = user?.role === 'recruiter'
    ? [{ icon: <MessageCircle />, t: 'Replies from candidates' }, { icon: <Calendar />, t: 'Interview reminders' }, { icon: <Bell />, t: 'Activity on your jobs' }]
    : [{ icon: <Trophy />, t: 'When you get shortlisted or selected' }, { icon: <Calendar />, t: 'Interview invites and changes' }, { icon: <MessageCircle />, t: 'Messages from recruiters' }];

  return (
    <Sheet open={ask} onClose={done}>
      <div className="text-center">
        <motion.div initial={{ rotate: -25, scale: 0.6 }} animate={{ rotate: [-25, 18, -12, 8, 0], scale: 1 }} transition={{ duration: 0.9 }} className="grad-brand mx-auto mb-4 flex size-16 items-center justify-center rounded-[22px] text-white shadow-[var(--shadow-float)]">
          <Bell className="size-8" />
        </motion.div>
        <h3 className="text-[21px] font-bold tracking-tight text-ink">Never miss an update</h3>
        <p className="mx-auto mt-1.5 max-w-[300px] text-[14.5px] leading-relaxed text-muted">Allow notifications and Hiremind tells you the moment something happens:</p>
      </div>
      <ul className="mx-auto mt-5 max-w-[320px] space-y-3">
        {items.map((x, i) => (
          <motion.li key={x.t} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.08 }} className="flex items-center gap-3 text-[14.5px] font-medium text-ink">
            <span className="flex size-9 items-center justify-center rounded-xl bg-blue-50 text-blue [&_svg]:size-[18px]">{x.icon}</span>
            {x.t}
          </motion.li>
        ))}
      </ul>
      <div className="mt-6 space-y-2.5">
        <Button block size="lg" icon={<Bell />} onClick={allow}>
          Allow notifications
        </Button>
        <Button block variant="outline" onClick={done}>
          Not now
        </Button>
      </div>
    </Sheet>
  );
}
