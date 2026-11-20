import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, Trash2, MessagesSquare, Send, ArrowLeft, CalendarCheck, PartyPopper, XCircle, Info, MessageSquare, UserCheck, Inbox, Lock, Download, ShieldAlert, BellRing } from 'lucide-react';
import { Avatar, Card, EmptyState, ErrorState, PageHeader, SkeletonCards, Tabs, Badge, Skeleton } from '../components/ui/Feedback';
import { Button, IconButton } from '../components/ui/Button';
import { Input, Textarea } from '../components/ui/Field';
import { Modal, useConfirm, useToast } from '../components/ui/Overlay';
import { api, ApiError } from '../lib/api';
import { notifyBadgeRefresh, useApi, useDocumentTitle, useFreshIds } from '../lib/hooks';
import { useDesktopNotify } from '../lib/desktopNotify';
import { useLiveEvent } from '../lib/realtime';
import { useAuth } from '../lib/auth';
import { cn, timeAgo } from '../lib/utils';
import type { Notification } from '../lib/types';

const N_ICON: Record<string, ReactNode> = {
  shortlisted: <UserCheck />,
  interview_invitation: <CalendarCheck />,
  interview_scheduled: <CalendarCheck />,
  selected: <PartyPopper />,
  rejected: <XCircle />,
  info_request: <Info />,
  recruiter_message: <MessageSquare />,
  candidate_message: <MessageSquare />,
  status_update: <Bell />,
};

export function NotificationsPage() {
  useDocumentTitle('Notifications');
  const { user } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const { data, loading, error, reload, setData } = useApi<{ notifications: Notification[]; unread: number }>(`/notifications${tab === 'unread' ? '?unread=1' : ''}`, [tab]);
  const [open, setOpen] = useState<Notification | null>(null);
  const toast = useToast();
  useLiveEvent(['notification'], () => reload());
  const freshN = useFreshIds(data?.notifications);

  const markRead = async (n: Notification, read = true) => {
    await api.patch(`/notifications/${n.id}`, { read });
    setData((d) => (d ? { ...d, unread: d.unread + (read ? -1 : 1), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, read } : x)) } : d));
    notifyBadgeRefresh();
  };
  const openNotif = (n: Notification) => {
    setOpen(n);
    if (!n.read) markRead(n).catch(() => undefined);
  };
  const remove = async (n: Notification) => {
    try {
      await api.del(`/notifications/${n.id}`);
      setData((d) => (d ? { ...d, notifications: d.notifications.filter((x) => x.id !== n.id) } : d));
      notifyBadgeRefresh();
    } catch (e) {
      toast.error('Could not delete', (e as ApiError).message);
    }
  };
  const readAll = async () => {
    await api.post('/notifications/read-all');
    reload();
    notifyBadgeRefresh();
    toast.success('All notifications marked as read');
  };
  const convId = open?.data?.conversationId as string | undefined;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description={user?.role === 'candidate' ? 'Interview invitations, decisions and recruiter messages.' : 'Replies from candidates and system updates.'}
        actions={
          <Button variant="secondary" icon={<CheckCheck className="size-4" />} onClick={readAll} disabled={!data?.unread}>
            Mark all as read
          </Button>
        }
      />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread', count: data?.unread }]} />
      {loading && !data ? (
        <SkeletonCards count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !data?.notifications.length ? (
        <EmptyState icon={<Inbox />} title={tab === 'unread' ? 'You’re all caught up' : 'No notifications yet'} description="Updates about your recruitment activity will appear here in real time." />
      ) : (
        <Card className="divide-y divide-line overflow-hidden">
          <AnimatePresence initial={false}>
            {data.notifications.map((n) => (
              <motion.div key={n.id} layout exit={{ opacity: 0, height: 0 }} className={cn('group flex items-start gap-3 px-4 py-3.5 sm:px-5', !n.read && 'bg-brand-50/40', freshN.has(n.id) && 'tl-new')}>
                <span className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-4', n.type === 'rejected' ? 'bg-miss-50 text-miss-600' : 'bg-brand-50 text-brand-700')}>{N_ICON[n.type] || <Bell />}</span>
                <button className="min-w-0 flex-1 text-left" onClick={() => openNotif(n)}>
                  <p className={cn('text-[14px]', n.read ? 'text-body' : 'font-semibold text-ink')}>{n.title}</p>
                  <p className="line-clamp-1 text-[13px] text-muted">{n.body}</p>
                  <p className="mt-0.5 text-[12px] text-muted">{timeAgo(n.createdAt)}</p>
                </button>
                {!n.read && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
                <div className="flex shrink-0 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <IconButton label={n.read ? 'Mark as unread' : 'Mark as read'} onClick={() => markRead(n, !n.read)}>
                    <CheckCheck className="size-4" />
                  </IconButton>
                  <IconButton label="Delete notification" onClick={() => remove(n)}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </Card>
      )}
      <Modal
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.title || ''}
        description={open ? new Date(open.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}
        footer={
          <>
            {convId && (
              <Button variant="secondary" onClick={() => nav(`/${user?.role}/messages/${convId}`)} icon={<MessagesSquare className="size-4" />}>
                Open conversation
              </Button>
            )}
            {!!open?.data?.matchId && user?.role === 'candidate' && (
              <Button variant="secondary" to={`/candidate/applications/${String(open.data.matchId)}`}>
                View job & recruiter
              </Button>
            )}
            <Button onClick={() => setOpen(null)}>Close</Button>
          </>
        }
      >
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-body">{open?.body}</p>
        {open?.data?.company && <p className="mt-4 text-[13px] text-muted">From: {String(open.data.company)}</p>}
      </Modal>
    </div>
  );
}

// ---------------- Messages ----------------
interface Conversation {
  id: string;
  subject: string | null;
  other: { id: string; name: string; avatarPath?: string | null; headline?: string | null; company?: string | null };
  lastMessage: { body: string; mine: boolean } | null;
  unread: number;
  lastMessageAt: string;
}
interface Thread {
  conversation: { id: string; subject: string | null };
  other: { id: string; name: string; role: string; avatarPath?: string | null; headline?: string | null; company?: string | null; designation?: string | null } | null;
  messages: { id: string; body: string; mine: boolean; createdAt: string; readAt: string | null }[];
}

export function MessagesPage() {
  useDocumentTitle('Messages');
  const { user } = useAuth();
  const { id } = useParams();
  const nav = useNavigate();
  const list = useApi<{ conversations: Conversation[] }>('/messages/conversations');
  useLiveEvent(['message', 'message_read'], () => list.reload());
  const base = `/${user?.role}/messages`;

  return (
    <div>
      <PageHeader title="Messages" description={user?.role === 'candidate' ? 'Conversations with recruiters who contacted you. Messages arrive in real time.' : 'Talk to candidates directly. Start a conversation from any candidate profile.'} />
      <Card className="grid h-[calc(100vh-15rem)] min-h-[480px] overflow-hidden lg:grid-cols-[320px_1fr]">
        <aside className={cn('flex min-h-0 flex-col border-line lg:border-r', id && 'hidden lg:flex')}>
          <div className="border-b border-line px-4 py-3 text-[13px] font-medium text-muted">Conversations</div>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            {list.loading && !list.data ? (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : list.error ? (
              <div className="p-4">
                <ErrorState message={list.error} onRetry={list.reload} />
              </div>
            ) : !list.data?.conversations.length ? (
              <div className="p-6 text-center text-[14px] text-muted">
                <MessagesSquare className="mx-auto mb-2 size-6 text-brand-600" />
                {user?.role === 'candidate' ? 'When a recruiter messages you, the conversation appears here.' : 'Open a candidate profile and choose “Message” to start a conversation.'}
                {user?.role === 'recruiter' && (
                  <div className="mt-4">
                    <Button size="sm" variant="secondary" to="/recruiter/candidates">
                      Browse candidates
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              list.data.conversations.map((c) => (
                <button key={c.id} onClick={() => nav(`${base}/${c.id}`)} className={cn('flex w-full gap-3 border-b border-line px-4 py-3 text-left transition-colors hover:bg-mist', id === c.id && 'bg-brand-50/60')}>
                  <Avatar name={c.other.name} path={c.other.avatarPath} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('truncate text-[14px]', c.unread ? 'font-semibold text-ink' : 'font-medium text-ink')}>{c.other.name}</span>
                      <span className="shrink-0 text-[11.5px] text-muted">{timeAgo(c.lastMessageAt)}</span>
                    </div>
                    <p className="truncate text-[12.5px] text-muted">{c.other.company || c.other.headline || ''}</p>
                    <p className={cn('truncate text-[13px]', c.unread ? 'text-ink' : 'text-muted')}>
                      {c.lastMessage ? `${c.lastMessage.mine ? 'You: ' : ''}${c.lastMessage.body}` : 'No messages yet'}
                    </p>
                  </div>
                  {c.unread > 0 && <span className="mt-1 h-5 min-w-5 rounded-full bg-brand-600 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{c.unread}</span>}
                </button>
              ))
            )}
          </div>
        </aside>
        <section className={cn('min-h-0 flex-col', id ? 'flex' : 'hidden lg:flex')}>
          {id ? (
            <ThreadView key={id} id={id} onBack={() => nav(base)} onChanged={list.reload} />
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-[14px] text-muted">
              <div>
                <MessagesSquare className="mx-auto mb-3 size-8 text-brand-600" />
                Select a conversation to read and reply.
              </div>
            </div>
          )}
        </section>
      </Card>
    </div>
  );
}

function ThreadView({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const { user } = useAuth();
  const t = useApi<Thread>(`/messages/conversations/${id}`, [id]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const markRead = () =>
    api
      .post(`/messages/conversations/${id}/read`)
      .then(() => {
        onChanged();
        notifyBadgeRefresh();
      })
      .catch(() => undefined);
  useEffect(() => {
    markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useLiveEvent(['message', 'message_read'], (p) => {
    if (!p.conversationId || p.conversationId === id) {
      t.reload();
      if (p.conversationId === id) markRead();
    }
  }, 8000);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [t.data?.messages.length]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      const r = await api.post<{ message: Thread['messages'][number] }>(`/messages/conversations/${id}/messages`, { body });
      t.setData((d) => (d ? { ...d, messages: d.messages.some((m) => m.id === r.message.id) ? d.messages : [...d.messages, r.message] } : d));
      setDraft('');
      onChanged();
    } catch (err) {
      toast.error('Message not sent', (err as ApiError).message);
    } finally {
      setSending(false);
    }
  };
  const groups = useMemo(() => {
    const out: { day: string; items: Thread['messages'] }[] = [];
    for (const m of t.data?.messages || []) {
      const day = new Date(m.createdAt).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      if (!out.length || out[out.length - 1].day !== day) out.push({ day, items: [] });
      out[out.length - 1].items.push(m);
    }
    return out;
  }, [t.data?.messages]);

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <IconButton label="Back to conversations" className="lg:hidden" onClick={onBack}>
          <ArrowLeft className="size-4" />
        </IconButton>
        {t.data?.other && (
          <>
            <Avatar name={t.data.other.name} path={t.data.other.avatarPath} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14.5px] font-semibold text-ink">{t.data.other.name}</p>
              <p className="truncate text-[12.5px] text-muted">
                {t.data.other.role === 'recruiter' ? [t.data.other.designation, t.data.other.company].filter(Boolean).join(' at ') : t.data.other.headline || 'Candidate'}
              </p>
            </div>
            {user?.role === 'recruiter' && (
              <Button size="sm" variant="secondary" to={`/recruiter/candidates/${t.data.other.id}`}>
                View profile
              </Button>
            )}
          </>
        )}
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 space-y-4 overflow-y-auto bg-mist/40 px-4 py-5">
        {t.loading && !t.data ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="ml-auto h-12 w-1/2" />
          </div>
        ) : t.error ? (
          <ErrorState message={t.error} onRetry={t.reload} />
        ) : (
          groups.map((g) => (
            <div key={g.day} className="space-y-2">
              <p className="text-center text-[11.5px] text-muted">{g.day}</p>
              {g.items.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('flex', m.mine ? 'justify-end' : 'justify-start')}>
                  <div className={cn('max-w-[78%] rounded-2xl px-3.5 py-2 text-[14px] shadow-[var(--shadow-card)]', m.mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-white text-ink')}>
                    <p className="whitespace-pre-line break-words">{m.body}</p>
                    <p className={cn('mt-0.5 text-right text-[11px]', m.mine ? 'text-white/70' : 'text-muted')}>
                      {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      {m.mine && (m.readAt ? ' · Seen' : ' · Sent')}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          ))
        )}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line bg-white p-3">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(e as unknown as FormEvent);
            }
          }}
          rows={1}
          placeholder="Write a message — Enter to send, Shift+Enter for a new line"
          aria-label="Message"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-xl border border-line px-3.5 py-2.5 text-[14px] outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
        />
        <Button type="submit" loading={sending} disabled={!draft.trim()} icon={<Send className="size-4" />}>
          Send
        </Button>
      </form>
    </>
  );
}

/** Recruiter: start or continue a conversation with a candidate. */
export function MessageCandidateModal({ open, onClose, candidateId, candidateName, mode = 'message' }: { open: boolean; onClose: () => void; candidateId: string; candidateName: string; mode?: 'message' | 'info_request' }) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const nav = useNavigate();
  useEffect(() => {
    if (open) {
      setSubject(mode === 'info_request' ? '' : '');
      setBody('');
      setErrors({});
    }
  }, [open, mode]);
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (subject.trim().length < 3) errs.subject = 'Add a short subject';
    if (body.trim().length < 10) errs.body = 'Message should be at least 10 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const r = await api.post<{ conversationId: string }>(`/recruiter/candidates/${candidateId}/message`, { kind: mode, subject, body });
      toast.success(mode === 'info_request' ? 'Information requested' : 'Message sent', `${candidateName} has been notified.`);
      onClose();
      nav(`/recruiter/messages/${r.conversationId}`);
    } catch (e) {
      const err = e as ApiError;
      setErrors(err.fields || {});
      toast.error('Could not send', err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'info_request' ? `Request information from ${candidateName}` : `Message ${candidateName}`}
      description="The candidate receives an in-app notification, an email and a real-time message."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={submit} icon={<Send className="size-4" />}>
            {mode === 'info_request' ? 'Send request' : 'Send message'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} error={errors.subject} placeholder={mode === 'info_request' ? 'e.g. Latest semester transcript' : 'e.g. Full Stack Developer role'} />
        <Textarea label="Message" rows={5} value={body} onChange={(e) => setBody(e.target.value)} error={errors.body} />
      </div>
    </Modal>
  );
}

// ---------------- Account settings (both roles) ----------------
export function AccountSecurity() {
  const { user, logout, verifyPassword, updatePassword } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const nav = useNavigate();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delErr, setDelErr] = useState('');

  const change = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!pw.currentPassword) er.currentPassword = 'Enter your current password';
    if (pw.newPassword.length < 8 || !/[A-Za-z]/.test(pw.newPassword) || !/\d/.test(pw.newPassword)) er.newPassword = 'At least 8 characters with a letter and a number';
    if (pw.newPassword !== pw.confirm) er.confirm = 'Passwords do not match';
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await verifyPassword(pw.currentPassword);
      await updatePassword(pw.newPassword);
      toast.success('Password changed', 'Updated in Supabase Auth.');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (e2) {
      setErrs({ currentPassword: (e2 as ApiError).message });
    } finally {
      setBusy(false);
    }
  };

  const exportData = async () => {
    try {
      const parts: Record<string, unknown> = { exportedAt: new Date().toISOString(), account: user };
      if (user?.role === 'candidate') {
        parts.profile = await api.get('/candidate/profile');
        for (const c of ['education', 'skills', 'projects', 'internships', 'certifications']) parts[c] = (await api.get<{ items: unknown[] }>(`/candidate/collections/${c}`)).items;
        parts.applications = (await api.get<{ applications: unknown[] }>('/candidate/applications')).applications;
      } else {
        parts.profile = await api.get('/recruiter/profile');
        parts.jds = (await api.get<{ jds: unknown[] }>('/recruiter/jds')).jds;
      }
      const blob = new Blob([JSON.stringify(parts, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'hiremind-my-data.json';
      a.click();
      toast.success('Your data was downloaded');
    } catch (e) {
      toast.error('Export failed', (e as ApiError).message);
    }
  };

  const del = async () => {
    if (!delPw) return setDelErr('Enter your password to confirm');
    try {
      await verifyPassword(delPw);
      await api.del('/auth/account');
      await logout();
      toast.success('Account deleted');
      nav('/', { replace: true });
    } catch (e) {
      setDelErr((e as ApiError).message);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Lock className="size-4 text-brand-600" /> Change password
        </h2>
        <form onSubmit={change} noValidate className="mt-5 grid gap-4 sm:max-w-md">
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={errs.currentPassword} />
          <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={errs.newPassword} />
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={errs.confirm} />
          <div>
            <Button type="submit" loading={busy}>
              Update password
            </Button>
          </div>
        </form>
      </Card>
      <BrowserNotificationsCard />
      <Card className="p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold">
          <Download className="size-4 text-brand-600" /> Download your data
        </h2>
        <p className="mt-1 text-[14px] text-muted">A JSON file with everything stored for your account.</p>
        <Button variant="secondary" className="mt-4" onClick={exportData}>
          Download my data
        </Button>
      </Card>
      <Card className="border-[#f3d3d8] p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold text-miss-600">
          <ShieldAlert className="size-4" /> Delete account
        </h2>
        <p className="mt-1 text-[14px] text-muted">Permanently removes your account, profile, files and history. This cannot be undone.</p>
        <Button
          variant="danger"
          className="mt-4"
          onClick={async () => {
            if (await confirm({ title: 'Delete your account?', message: 'All of your data will be permanently deleted.', confirmLabel: 'Continue', tone: 'danger' })) setDelOpen(true);
          }}
        >
          Delete account
        </Button>
      </Card>
      <Modal
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Confirm with your password"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDelOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={del}>
              Delete permanently
            </Button>
          </>
        }
      >
        <Input label="Password" type="password" value={delPw} onChange={(e) => (setDelPw(e.target.value), setDelErr(''))} error={delErr} />
      </Modal>
      <p className="text-[13px] text-muted">
        Need help? <Link to="/contact" className="text-brand-700 underline">Contact support</Link>
      </p>
    </div>
  );
}

function BrowserNotificationsCard() {
  const { permission, enabled, enable, disable, test } = useDesktopNotify();
  const toast = useToast();
  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold">
        <BellRing className="size-4 text-brand-600" /> Browser notifications
      </h2>
      <p className="mt-1 text-[14px] text-muted">
        Show interview invitations and schedules, shortlist and selection updates, and new messages as system notifications on this device, even when Hiremind is in a background tab.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {permission === 'unsupported' ? (
          <p className="text-[14px] text-body">This browser does not support notifications. On iPhone, add Hiremind to your Home Screen first.</p>
        ) : permission === 'denied' ? (
          <p className="text-[14px] text-miss-600">Notifications are blocked for this site. Click the lock icon in the address bar, set Notifications to Allow, then reload the page.</p>
        ) : enabled ? (
          <>
            <Badge tone="brand">On for this browser</Badge>
            <Button size="sm" variant="secondary" onClick={() => test()}>
              Send a test notification
            </Button>
            <Button size="sm" variant="ghost" onClick={disable}>
              Turn off
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            icon={<BellRing className="size-3.5" />}
            onClick={async () => {
              const p = await enable();
              if (p === 'granted') toast.success('Browser notifications turned on');
              else if (p === 'denied') toast.error('Notifications blocked', 'Allow them from the address bar to turn them on.');
            }}
          >
            Turn on notifications
          </Button>
        )}
      </div>
      <p className="mt-3 text-[12.5px] text-muted">Browser notifications appear while Hiremind is open in any tab. When the site is closed, the same updates are sent by email (once email sending is set up on the server).</p>
    </Card>
  );
}
