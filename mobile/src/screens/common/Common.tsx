/** Screens used by both roles: messages, chat thread, notifications and account settings. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, BellOff, CheckCheck, Trash2, MessageCircle, Send, LogOut, KeyRound, ShieldAlert, Info, ChevronRight, Calendar, Briefcase, UserCheck, Sparkles, Mail } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, refreshBadges } from '../../lib/hooks';
import { useLive } from '../../lib/realtime';
import { useAuth } from '../../lib/auth';
import { useNav, type Params } from '../../lib/nav';
import { cn, fmtTime, timeAgo } from '../../lib/utils';
import { haptic, isNative } from '../../lib/env';
import { clearLocal, getPermission, requestPermission, type Perm } from '../../lib/notify';
import { forgetLogin, updateSavedPassword } from '../../lib/credentials';
import type { Notification } from '../../lib/types';
import { Avatar, Button, Empty, ErrorBox, Group, ListRow, Pill, Reveal, SkeletonList } from '../../ui/core';
import { Input } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useConfirm, useToast } from '../../ui/Sheet';
import { Wordmark } from '../../ui/Brand';

// ---------------------------------------------------------------- Messages (tab)
interface Conversation {
  id: string;
  subject: string | null;
  other: { id: string; name: string; avatarPath?: string | null; headline?: string | null; company?: string | null };
  lastMessage: { body: string; mine: boolean } | null;
  unread: number;
  lastMessageAt: string;
}

export function MessagesTab({ tabbar = true }: { tabbar?: boolean }) {
  const nav = useNav();
  const { data, loading, error, reload } = useApi<{ conversations: Conversation[] }>('/messages/conversations');
  useLive(['message', 'message_read'], () => reload());
  const [q, setQ] = useState('');
  const list = (data?.conversations || []).filter((c) => !q || c.other.name.toLowerCase().includes(q.toLowerCase()) || (c.subject || '').toLowerCase().includes(q.toLowerCase()));
  return (
    <Screen title="Messages" large tabbar={tabbar} back={false} onRefresh={reload}>
      <div className="mb-4 mt-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations" className="h-11 w-full rounded-2xl bg-soft px-4 text-[15px] outline-none placeholder:text-faint" />
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <SkeletonList rows={6} />
      ) : !list.length ? (
        <Empty icon={<MessageCircle />} title="No conversations yet" text="When a recruiter contacts you — or you message one — the chat appears here." />
      ) : (
        <div className="-mx-4">
          {list.map((c, i) => (
            <Reveal key={c.id} i={i}>
              <button
                onClick={() => {
                  haptic('light');
                  nav.push('thread', { id: c.id });
                }}
                className="flex w-full items-center gap-3.5 px-4 py-3 text-left active:bg-soft"
              >
                <Avatar name={c.other.name} path={c.other.avatarPath} size={52} />
                <div className="min-w-0 flex-1 border-b border-line/60 pb-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={cn('truncate text-[15.5px] text-ink', c.unread ? 'font-bold' : 'font-semibold')}>{c.other.name}</p>
                    <span className={cn('shrink-0 text-[12px]', c.unread ? 'font-semibold text-blue' : 'text-faint')}>{timeAgo(c.lastMessageAt)}</span>
                  </div>
                  <p className="truncate text-[12.5px] text-muted">{c.subject || c.other.company || c.other.headline || ' '}</p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className={cn('min-w-0 flex-1 truncate text-[14px]', c.unread ? 'font-medium text-ink' : 'text-muted')}>
                      {c.lastMessage ? `${c.lastMessage.mine ? 'You: ' : ''}${c.lastMessage.body}` : 'No messages yet'}
                    </p>
                    {!!c.unread && <span className="grad-brand flex min-w-[22px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold leading-[22px] text-white">{c.unread}</span>}
                  </div>
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------- Thread (chat)
interface Thread {
  conversation: { id: string; subject: string | null };
  other: { id: string; name: string; role: string; avatarPath?: string | null; headline?: string | null; company?: string | null; designation?: string | null } | null;
  messages: { id: string; body: string; mine: boolean; createdAt: string; readAt: string | null }[];
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(Date.now() - 864e5);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === t.getFullYear() ? undefined : 'numeric' });
}

export function ThreadScreen({ params }: { params: Params }) {
  const toast = useToast();
  const { data, error, reload, setData } = useApi<Thread>(`/messages/conversations/${params.id}`, [params.id]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useLive(['message', 'message_read'], (p) => {
    if (!p.conversationId || p.conversationId === params.id) reload();
  }, 8000);

  useEffect(() => {
    clearLocal(`c-${params.id}`);
  }, [params.id]);
  useEffect(() => {
    if (!data) return;
    api
      .post(`/messages/conversations/${params.id}/read`)
      .then(refreshBadges)
      .catch(() => undefined);
  }, [data?.messages.length, params.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    endRef.current?.scrollIntoView({ behavior: first.current ? 'auto' : 'smooth' });
    if (data) first.current = false;
  }, [data?.messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    haptic('light');
    try {
      const r = await api.post<{ message: Thread['messages'][number] }>(`/messages/conversations/${params.id}/messages`, { body });
      setData((d) => (d ? { ...d, messages: [...d.messages, r.message] } : d));
      setText('');
    } catch (e) {
      toast.error('Message not sent', errMsg(e));
    } finally {
      setSending(false);
    }
  };

  const o = data?.other;
  let lastDay = '';
  return (
    <div className="flex h-full flex-col bg-[#f7f8fc]">
      <Screen
        title={o?.name || 'Chat'}
        className="!h-auto min-h-0 flex-1 !bg-[#f7f8fc]"
        headerClass="!bg-white/95"
        right={o ? <Avatar name={o.name} path={o.avatarPath} size={34} className="mr-2" /> : null}
      >
        {o && (
          <div className="py-4 text-center">
            <p className="text-[12.5px] text-muted">{[o.designation, o.company || o.headline].filter(Boolean).join(' · ') || (o.role === 'recruiter' ? 'Recruiter' : 'Candidate')}</p>
            {data?.conversation.subject && <p className="mt-1 inline-block rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-body shadow-sm">{data.conversation.subject}</p>}
          </div>
        )}
        {error && <ErrorBox message={error} onRetry={reload} />}
        <div className="space-y-1.5 pb-2">
          {data?.messages.map((m, i) => {
            const day = dayLabel(m.createdAt);
            const showDay = day !== lastDay;
            lastDay = day;
            const next = data.messages[i + 1];
            const tail = !next || next.mine !== m.mine;
            return (
              <div key={m.id}>
                {showDay && (
                  <div className="my-3 text-center">
                    <span className="rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-muted shadow-sm">{day}</span>
                  </div>
                )}
                <motion.div initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={cn('flex', m.mine ? 'justify-end' : 'justify-start')}>
                  <div
                    data-selectable
                    className={cn(
                      'max-w-[80%] whitespace-pre-wrap break-words px-4 py-2.5 text-[15px] leading-snug',
                      m.mine ? 'grad-brand rounded-[20px] text-white' : 'rounded-[20px] bg-white text-ink shadow-sm',
                      tail && (m.mine ? 'rounded-br-md' : 'rounded-bl-md')
                    )}
                  >
                    {m.body}
                    <span className={cn('mt-1 flex items-center justify-end gap-1 text-[10.5px]', m.mine ? 'text-white/70' : 'text-faint')}>
                      {fmtTime(m.createdAt)}
                      {m.mine && <CheckCheck className={cn('size-3.5', m.readAt ? 'text-white' : 'text-white/50')} />}
                    </span>
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>
        <div ref={endRef} />
      </Screen>
      <div className="safe-bottom shrink-0 border-t border-line/70 bg-white px-3 pt-2.5">
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={1}
            placeholder="Write a message…"
            className="max-h-32 min-h-[46px] flex-1 resize-none rounded-[23px] bg-soft px-4 py-3 text-[15.5px] leading-snug outline-none placeholder:text-faint"
            onInput={(e) => {
              const t = e.currentTarget;
              t.style.height = 'auto';
              t.style.height = Math.min(128, t.scrollHeight) + 'px';
            }}
          />
          <motion.button whileTap={{ scale: 0.9 }} onClick={send} disabled={!text.trim() || sending} aria-label="Send" className="grad-brand flex size-[46px] shrink-0 items-center justify-center rounded-full text-white shadow-[var(--shadow-float)] disabled:opacity-40">
            <Send className="size-5" />
          </motion.button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Notifications
const NOTIF_ICON: Record<string, React.ReactNode> = {
  interview_scheduled: <Calendar />,
  interview: <Calendar />,
  status_update: <Briefcase />,
  shortlisted: <UserCheck />,
  recruiter_message: <MessageCircle />,
  candidate_message: <MessageCircle />,
  message: <MessageCircle />,
  discovery: <Sparkles />,
  info_request: <Mail />,
};

export function NotificationsScreen() {
  const nav = useNav();
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const { data, loading, error, reload, setData } = useApi<{ notifications: Notification[]; unread: number }>(`/notifications${tab === 'unread' ? '?unread=1' : ''}`, [tab]);
  useLive(['notification'], () => reload());

  const markAll = async () => {
    try {
      await api.post('/notifications/read-all');
      setData((d) => (d ? { ...d, unread: 0, notifications: d.notifications.map((n) => ({ ...n, read: true })) } : d));
      refreshBadges();
      haptic('success');
    } catch (e) {
      toast.error('Failed', errMsg(e));
    }
  };
  const open = async (n: Notification) => {
    if (!n.read) {
      api
        .patch(`/notifications/${n.id}`, { read: true })
        .then(refreshBadges)
        .catch(() => undefined);
      setData((d) => (d ? { ...d, unread: Math.max(0, d.unread - 1), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, read: true } : x)) } : d));
    }
    const d = n.data || {};
    if (d.conversationId) nav.push('thread', { id: d.conversationId });
    else if (d.matchId) nav.push(user?.role === 'recruiter' ? 'match' : 'application', { id: d.matchId });
  };
  const remove = async (n: Notification) => {
    setData((d) => (d ? { ...d, notifications: d.notifications.filter((x) => x.id !== n.id) } : d));
    api
      .del(`/notifications/${n.id}`)
      .then(refreshBadges)
      .catch(() => reload());
  };

  return (
    <Screen
      title="Notifications"
      large
      onRefresh={reload}
      right={
        data?.unread ? (
          <button onClick={markAll} className="tap mr-2 text-[13.5px] font-semibold text-blue">
            Read all
          </button>
        ) : null
      }
    >
      <div className="mb-4 mt-3 flex gap-2">
        <Pill active={tab === 'all'} onClick={() => setTab('all')}>
          All
        </Pill>
        <Pill active={tab === 'unread'} onClick={() => setTab('unread')}>
          Unread {data?.unread ? `(${data.unread})` : ''}
        </Pill>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <SkeletonList />
      ) : !data?.notifications.length ? (
        <Empty icon={<BellOff />} title={tab === 'unread' ? "You're all caught up" : 'No notifications yet'} text="Interview invites, status updates and messages will show up here." />
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {data.notifications.map((n, i) => (
              <motion.div key={n.id} layout exit={{ opacity: 0, x: -80, height: 0, marginBottom: 0 }}>
                <Reveal i={i}>
                  <SwipeRow onDelete={() => remove(n)}>
                    <button onClick={() => open(n)} className={cn('flex w-full items-start gap-3 rounded-[20px] p-3.5 text-left', n.read ? 'bg-white' : 'bg-blue-50/70')}>
                      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-5', n.read ? 'bg-soft text-body' : 'grad-brand text-white')}>{NOTIF_ICON[n.type] || <Bell />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={cn('text-[14.5px] leading-snug text-ink', n.read ? 'font-medium' : 'font-bold')}>{n.title}</span>
                          <span className="shrink-0 text-[11.5px] text-faint">{timeAgo(n.createdAt)}</span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-muted">{n.body}</span>
                      </span>
                    </button>
                  </SwipeRow>
                </Reveal>
              </motion.div>
            ))}
          </AnimatePresence>
          <p className="pt-2 text-center text-[12px] text-faint">Swipe left on a notification to delete it</p>
        </div>
      )}
    </Screen>
  );
}

/** Swipe left to reveal Delete. */
export function SwipeRow({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-[20px] border border-line/70 shadow-[var(--shadow-card)]">
      <div className="absolute inset-y-0 right-0 flex w-24 items-center justify-center bg-bad text-white">
        <Trash2 className="size-5" />
      </div>
      <motion.div
        drag="x"
        dragConstraints={{ left: -96, right: 0 }}
        dragElastic={0.1}
        onDragEnd={(_, info) => {
          if (info.offset.x < -140) {
            haptic('medium');
            onDelete();
          }
        }}
        className="relative bg-white"
        style={{ touchAction: 'pan-y' }}
      >
        {children}
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------- Account / settings
export function AccountScreen() {
  const { user, logout, updatePassword } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ a: '', b: '' });
  const [busy, setBusy] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState('');
  const [perm, setPerm] = useState<Perm>('unsupported');
  useEffect(() => {
    getPermission().then(setPerm);
    const h = () => document.visibilityState === 'visible' && getPermission().then(setPerm);
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
  const notifTap = async () => {
    if (perm === 'granted') return toast.info('Notifications are on', 'To turn them off, use your phone Settings → Apps → Hiremind AI → Notifications.');
    if (perm === 'denied') return toast.info('Notifications are blocked', 'Open phone Settings → Apps → Hiremind AI → Notifications and allow them.');
    const p = await requestPermission();
    setPerm(p);
    if (p === 'granted') toast.success('Notifications are on');
  };

  const changePw = async () => {
    if (pw.a.length < 8) return toast.error('Use at least 8 characters');
    if (pw.a !== pw.b) return toast.error('Passwords do not match');
    setBusy(true);
    try {
      await updatePassword(pw.a);
      await updateSavedPassword(pw.a);
      toast.success('Password updated');
      setPwOpen(false);
      setPw({ a: '', b: '' });
    } catch (e) {
      toast.error('Could not update', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const doLogout = async () => {
    if (await confirm({ title: 'Log out?', text: 'You can log back in any time with your email and password.', confirm: 'Log out' })) await logout();
  };
  const deleteAccount = async () => {
    setBusy(true);
    try {
      await api.del('/auth/account');
      await forgetLogin();
      toast.success('Account deleted');
      await logout();
    } catch (e) {
      toast.error('Could not delete', errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Settings" large>
      <div className="mt-4 flex items-center gap-3.5 rounded-[var(--radius-card)] bg-soft p-4">
        <Avatar name={user?.fullName} path={user?.avatarPath} size={52} />
        <div className="min-w-0">
          <p className="truncate text-[16px] font-bold text-ink">{user?.fullName}</p>
          <p className="truncate text-[13.5px] text-muted">{user?.email}</p>
          <p className="mt-0.5 text-[12px] font-semibold capitalize text-blue">{user?.role}</p>
        </div>
      </div>
      {isNative && (
        <>
          <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Notifications</p>
          <Group>
            <ListRow
              icon={perm === 'granted' ? <Bell /> : <BellOff />}
              tone={perm === 'granted' ? 'good' : 'gray'}
              title="Phone notifications"
              sub={perm === 'granted' ? 'On — interviews, shortlists and messages' : perm === 'denied' ? 'Blocked in phone settings' : 'Off — tap to turn on'}
              right={<span className={cn('text-[13px] font-bold', perm === 'granted' ? 'text-good' : 'text-faint')}>{perm === 'granted' ? 'ON' : 'OFF'}</span>}
              onClick={notifTap}
            />
          </Group>
        </>
      )}
      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Security</p>
      <Group>
        <ListRow icon={<KeyRound />} title="Change password" onClick={() => setPwOpen(true)} />
        <ListRow icon={<LogOut />} title="Log out" tone="gray" onClick={doLogout} />
      </Group>
      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">About</p>
      <Group>
        <ListRow icon={<Info />} title="About Hiremind AI" sub="Version 1.0 · Evidence-based hiring" right={<ChevronRight className="size-5 text-faint" />} onClick={() => toast.info('Hiremind AI', 'Sanjivani University · Final Year Project · 2026')} />
      </Group>
      <p className="mb-2 ml-1 mt-6 text-[12.5px] font-semibold uppercase tracking-wide text-faint">Danger zone</p>
      <Group>
        <ListRow icon={<ShieldAlert />} danger title="Delete account" sub="Removes your profile and data permanently" onClick={() => setDelOpen(true)} />
      </Group>
      <div className="mt-10 flex justify-center opacity-70">
        <Wordmark size={18} tagline />
      </div>

      <Sheet open={pwOpen} onClose={() => setPwOpen(false)} title="Change password" footer={<Button block loading={busy} onClick={changePw}>Update password</Button>}>
        <Input label="New password" type="password" value={pw.a} onChange={(e) => setPw((s) => ({ ...s, a: e.target.value }))} placeholder="At least 8 characters" />
        <Input label="Confirm new password" type="password" value={pw.b} onChange={(e) => setPw((s) => ({ ...s, b: e.target.value }))} />
      </Sheet>
      <Sheet
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Delete your account?"
        subtitle="This permanently deletes your profile, applications, messages and files. It cannot be undone."
        footer={
          <Button block variant="danger" disabled={delText !== 'DELETE'} loading={busy} onClick={deleteAccount}>
            Delete forever
          </Button>
        }
      >
        <Input label='Type "DELETE" to confirm' value={delText} onChange={(e) => setDelText(e.target.value)} autoCapitalize="characters" />
      </Sheet>
    </Screen>
  );
}
