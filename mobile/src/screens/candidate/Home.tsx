import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, FileText, Wand2, FolderGit2, Calendar, Eye, EyeOff, GraduationCap, Briefcase, Award, Wrench, Sparkles, Trophy, ChevronRight, Video, MapPin, Phone, UploadCloud, PenLine, Clock } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { useApi, useBadges } from '../../lib/hooks';
import { useLive } from '../../lib/realtime';
import { useAuth } from '../../lib/auth';
import { useNav, useRefreshOn } from '../../lib/nav';
import { cn, firstName, fmtDate, greeting, modeLabel, statusTone, timeAgo } from '../../lib/utils';
import { haptic, openUrl } from '../../lib/env';
import type { Activity, HiddenSkill, Interview, Notification, PipelineStatus, PlacementInfo } from '../../lib/types';
import { Avatar, Badge, Button, Card, Empty, ErrorBox, IconButton, Reveal, Ring, Section, SeeAll, Skeleton, Stat } from '../../ui/core';
import { Donut } from '../../ui/Charts';
import { FilePick } from '../../ui/Form';
import { Screen } from '../../ui/Screen';
import { Sheet, useToast } from '../../ui/Sheet';

export interface CandOverview {
  name: string;
  completion: { percent: number; checks: { label: string; ok: boolean }[] };
  counts: { skills: number; projects: number; internships: number; certifications: number; education: number };
  visibility: 'visible' | 'hidden';
  activities: Activity[];
  notifications: Notification[];
  unread: number;
  applications: { id: string; jobTitle: string; company: string | null; status: PipelineStatus; statusLabel: string; updatedAt: string }[];
  interviews: (Interview & { jobTitle: string; company: string })[];
  hiddenSkills: HiddenSkill[];
  placement?: PlacementInfo;
  resume?: { uploaded: boolean; readable: boolean };
  charts?: { profileMix: { name: string; value: number }[]; skillsByCategory: { name: string; value: number }[]; applicationsByStatus: { name: string; value: number }[] };
}

export function CandidateHome() {
  const nav = useNav();
  const { user } = useAuth();
  const badges = useBadges(true);
  const { data, loading, error, reload, setData } = useApi<CandOverview>('/candidate/overview');
  useLive(['notification'], () => reload());
  useRefreshOn(['profile', 'applications'], reload);

  const d = data;
  const pct = d?.completion.percent ?? 0;
  const nextStep = d?.completion.checks.find((c) => !c.ok);
  const upcoming = (d?.interviews || []).filter((i) => i.status !== 'cancelled' && i.status !== 'completed');

  return (
    <Screen
      title="Home"
      tabbar
      back={false}
      onRefresh={reload}
      left={
        <button onClick={() => nav.push('profileEdit')} className="tap ml-2">
          <Avatar name={user?.fullName} path={user?.avatarPath} size={36} />
        </button>
      }
      right={
        <IconButton label="Notifications" badge={badges.notifications} onClick={() => nav.push('notifications')}>
          <Bell />
        </IconButton>
      }
    >
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-1">
        <p className="text-[14.5px] font-medium text-muted">{greeting()},</p>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{firstName(d?.name || user?.fullName)} 👋</h1>
      </motion.div>

      {error && <div className="mt-4"><ErrorBox message={error} onRetry={reload} /></div>}

      {/* Profile strength hero */}
      {loading && !d ? (
        <Skeleton className="mt-5 h-[150px] rounded-[26px]" />
      ) : d ? (
        <Reveal className="mt-5">
          <div className="relative overflow-hidden rounded-[26px] bg-navy p-5 text-white">
            <div className="absolute -right-10 -top-12 size-44 rounded-full bg-gradient-to-br from-blue to-violet opacity-60 blur-2xl" />
            <div className="relative flex items-center gap-4">
              <Ring value={pct} size={86} stroke={8} id="home">
                <span className="text-[20px] font-bold">{pct}%</span>
              </Ring>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-white/70">Profile strength</p>
                <p className="mt-0.5 text-[17px] font-bold leading-snug">{pct >= 90 ? 'Excellent — recruiters can see your proof' : pct >= 60 ? 'Looking good, a few steps left' : 'Let’s build your profile'}</p>
                {nextStep && <p className="mt-1 truncate text-[12.5px] text-white/70">Next: {nextStep.label}</p>}
              </div>
            </div>
            <div className="relative mt-4 flex gap-2">
              <Button size="sm" className="flex-1 !bg-white !text-navy !shadow-none" icon={<Wand2 />} onClick={() => nav.push(d.resume?.readable ? 'autofill' : 'resume')}>
                Auto-fill
              </Button>
              <Button size="sm" variant="dark" className="flex-1 !bg-white/15" icon={<PenLine />} onClick={() => nav.push('collection', { name: 'education' })}>
                Fill manually
              </Button>
            </div>
          </div>
        </Reveal>
      ) : null}

      {d?.placement?.placed && <PlacedCard placement={d.placement} onChange={(p) => setData((x) => (x ? { ...x, placement: p } : x))} />}

      {/* Stats */}
      {d && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            { k: 'projects', label: 'Projects', icon: <FolderGit2 />, tone: 'blue' as const, v: d.counts.projects },
            { k: 'internships', label: 'Internships', icon: <Briefcase />, tone: 'violet' as const, v: d.counts.internships },
            { k: 'skills', label: 'Skills', icon: <Wrench />, tone: 'good' as const, v: d.counts.skills },
            { k: 'certifications', label: 'Certifications', icon: <Award />, tone: 'warn' as const, v: d.counts.certifications },
          ].map((s, i) => (
            <Reveal key={s.k} i={i}>
              <Stat label={s.label} value={s.v} icon={s.icon} tone={s.tone} onClick={() => nav.push(s.k === 'skills' ? 'skills' : 'collection', { name: s.k })} />
            </Reveal>
          ))}
        </div>
      )}

      {/* Visibility */}
      {d && (
        <Reveal>
          <Card className="mt-3 flex items-center gap-3" onClick={() => nav.push('privacy')}>
            <span className={cn('flex size-10 items-center justify-center rounded-2xl', d.visibility === 'visible' ? 'bg-good-50 text-good' : 'bg-soft text-muted')}>{d.visibility === 'visible' ? <Eye className="size-5" /> : <EyeOff className="size-5" />}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-ink">{d.visibility === 'visible' ? 'Visible to recruiters' : 'Hidden from recruiters'}</p>
              <p className="text-[12.5px] text-muted">{d.visibility === 'visible' ? 'You can appear in shortlists' : 'Turn on to be discovered'}</p>
            </div>
            <ChevronRight className="size-5 text-faint" />
          </Card>
        </Reveal>
      )}

      {/* Upcoming interviews */}
      {upcoming.length > 0 && (
        <Section title="Upcoming interviews" action={<SeeAll onClick={() => nav.push('interviews')} />}>
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
            {upcoming.map((i, n) => (
              <motion.div key={i.id} initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: n * 0.06 }} className="w-[82%] shrink-0 snap-start">
                <InterviewCard i={i} />
              </motion.div>
            ))}
          </div>
        </Section>
      )}

      {/* Applications */}
      {d && (
        <Section title="Your applications" action={d.applications.length ? <SeeAll onClick={() => nav.setTab('applications')} /> : undefined}>
          {!d.applications.length ? (
            <Card className="text-center">
              <Trophy className="mx-auto mb-2 size-8 text-warn" />
              <p className="text-[15px] font-semibold text-ink">No applications yet</p>
              <p className="mt-1 text-[13.5px] text-muted">When a recruiter shortlists you, it shows up here with live status.</p>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {d.applications.slice(0, 3).map((a, i) => (
                <Reveal key={a.id} i={i}>
                  <Card onClick={() => nav.push('application', { id: a.id })} className="flex items-center gap-3">
                    <span className="grad-brand flex size-11 shrink-0 items-center justify-center rounded-2xl text-white">
                      <Briefcase className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-ink">{a.jobTitle}</p>
                      <p className="truncate text-[12.5px] text-muted">{a.company || 'Company'} · {timeAgo(a.updatedAt)}</p>
                    </div>
                    <Badge tone={statusTone(a.status)}>{a.statusLabel}</Badge>
                  </Card>
                </Reveal>
              ))}
            </div>
          )}
        </Section>
      )}

      {/* Charts */}
      {d?.charts && d.charts.profileMix.some((x) => x.value > 0) && (
        <Section title="Your profile at a glance">
          <Reveal>
            <Card>
              <Donut data={d.charts.profileMix} center={{ value: d.charts.profileMix.reduce((s, x) => s + x.value, 0), label: 'Items' }} />
            </Card>
          </Reveal>
        </Section>
      )}

      {/* Hidden skills */}
      {!!d?.hiddenSkills.length && (
        <Section title={<span className="flex items-center gap-2"><Sparkles className="size-5 text-violet" /> Skills found in your work</span>}>
          <Reveal>
            <Card>
              <p className="mb-3 text-[13px] text-muted">We spotted these in your projects and internships. Add them to your skills to get matched for them.</p>
              <div className="flex flex-wrap gap-2">
                {d.hiddenSkills.slice(0, 12).map((h) => (
                  <button key={h.skill + h.sourceId} onClick={() => nav.push('skills')} className="rounded-full bg-violet-50 px-3 py-1.5 text-[13px] font-semibold text-violet">
                    + {h.skill}
                  </button>
                ))}
              </div>
            </Card>
          </Reveal>
        </Section>
      )}

      {/* Activity */}
      {!!d?.activities.length && (
        <Section title="Recent activity">
          <Card>
            <ol className="relative ml-2 border-l-2 border-line">
              {d.activities.slice(0, 6).map((a, i) => (
                <Reveal key={a.id} i={i}>
                  <li className="mb-4 ml-4 last:mb-0">
                    <span className="grad-brand absolute -left-[7px] mt-1.5 size-3 rounded-full ring-4 ring-white" />
                    <p className="text-[14px] leading-snug text-ink">{a.message}</p>
                    <p className="mt-0.5 text-[12px] text-faint">{timeAgo(a.createdAt)}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </Card>
        </Section>
      )}

      {d && <SetupPrompt overview={d} userId={user?.id || ''} onSaved={reload} />}
    </Screen>
  );
}

export function InterviewCard({ i, onClick }: { i: Interview & { jobTitle?: string; company?: string }; onClick?: () => void }) {
  const icon = i.mode === 'video' ? <Video className="size-4" /> : i.mode === 'phone' ? <Phone className="size-4" /> : <MapPin className="size-4" />;
  const date = i.date ? new Date(`${i.date}T${i.time || '00:00'}`) : null;
  return (
    <Card onClick={onClick} className="!p-0 overflow-hidden">
      <div className="grad-brand flex items-center gap-3 px-4 py-3 text-white">
        <div className="flex size-12 flex-col items-center justify-center rounded-2xl bg-white/20 leading-none">
          <span className="text-[11px] font-semibold uppercase">{date ? date.toLocaleDateString('en-IN', { month: 'short' }) : '—'}</span>
          <span className="text-[19px] font-bold">{date ? date.getDate() : '?'}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">{i.jobTitle || 'Interview'}</p>
          <p className="truncate text-[12.5px] text-white/80">{i.company || i.candidateName || ''}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3 text-[13px] text-body">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <Clock className="size-4 text-muted" /> {i.time || 'Time TBD'} · {i.durationMin}m
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          {icon} {modeLabel(i.mode)}
        </span>
        <Badge tone={i.status === 'scheduled' ? 'good' : 'warn'} className="ml-auto capitalize">
          {i.status}
        </Badge>
      </div>
      {i.meetingLink && i.status !== 'cancelled' && (
        <div className="px-4 pb-3">
          <Button size="sm" block variant="secondary" icon={<Video />} onClick={() => openUrl(i.meetingLink!)}>
            Join meeting
          </Button>
        </div>
      )}
      {i.location && <p className="px-4 pb-3 text-[12.5px] text-muted">📍 {i.location}</p>}
    </Card>
  );
}

function PlacedCard({ placement, onChange }: { placement: PlacementInfo; onChange: (p: PlacementInfo) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const p0 = placement.placements[0];
  const set = async (open: boolean) => {
    if (open === placement.openToOffers) return;
    setBusy(true);
    try {
      const r = await api.put<{ placement: PlacementInfo }>('/candidate/offers', { openToOffers: open });
      onChange(r.placement);
      toast.success(open ? 'Open to more offers: ON' : 'Open to more offers: OFF');
    } catch (e) {
      toast.error('Could not update', errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Reveal>
      <div className="mt-4 rounded-[24px] bg-gradient-to-br from-good-50 to-white p-4 ring-1 ring-good/20">
        <div className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-good text-white">
            <Trophy className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[15.5px] font-bold text-ink">You're placed! 🎉</p>
            <p className="truncate text-[13px] text-muted">{p0 ? `${p0.jobTitle || 'Selected'} at ${p0.company}` : 'Selected by a recruiter'}</p>
          </div>
        </div>
        <p className="mb-2 mt-3 text-[13.5px] font-semibold text-ink">Open to more offers?</p>
        <div className="grid grid-cols-2 gap-2">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              disabled={busy}
              onClick={() => set(v)}
              className={cn('tap rounded-2xl border-2 py-2.5 text-[14px] font-semibold', placement.openToOffers === v ? (v ? 'border-good bg-good text-white' : 'border-navy bg-navy text-white') : 'border-line bg-white text-body')}
            >
              {v ? 'Yes, open' : 'No, not looking'}
            </button>
          ))}
        </div>
      </div>
    </Reveal>
  );
}

/** Shown ~2.5 s after opening Home when the profile is still thin: auto-fill or manual. */
function SetupPrompt({ overview, userId, onSaved }: { overview: CandOverview; userId: string; onSaved: () => void }) {
  const nav = useNav();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const laterKey = `hiremind-setup-later-${userId}`;
  const neverKey = `hiremind-setup-never-${userId}`;
  const needs = overview.completion.percent < 80 || overview.counts.education === 0 || overview.counts.projects === 0 || overview.counts.skills < 3;

  useEffect(() => {
    if (!needs || !userId) return;
    try {
      if (sessionStorage.getItem(laterKey) || localStorage.getItem(neverKey)) return;
    } catch {
      /* ignore */
    }
    const t = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(t);
  }, [needs, userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const later = () => {
    try {
      sessionStorage.setItem(laterKey, '1');
    } catch {
      /* ignore */
    }
    setOpen(false);
  };
  const never = () => {
    try {
      localStorage.setItem(neverKey, '1');
    } catch {
      /* ignore */
    }
    setOpen(false);
  };
  const upload = async (f: File) => {
    setUploading(true);
    try {
      const r = await api.upload<{ readable: boolean }>('/candidate/resume', f);
      onSaved();
      if (!r.readable) {
        toast.error('Could not read this resume', 'Upload a text-based PDF or DOCX, or fill in manually.');
        return;
      }
      later();
      nav.push('autofill');
    } catch (e) {
      toast.error('Upload failed', errMsg(e));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Sheet open={open} onClose={later}>
      <div className="text-center">
        <motion.div initial={{ scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="grad-brand mx-auto mb-4 flex size-16 items-center justify-center rounded-[22px] text-white shadow-[var(--shadow-float)]">
          <Sparkles className="size-8" />
        </motion.div>
        <h3 className="text-[21px] font-bold tracking-tight text-ink">Let's finish your profile</h3>
        <p className="mx-auto mt-1.5 max-w-[300px] text-[14.5px] leading-relaxed text-muted">Recruiters find you through your projects, internships and skills. How would you like to add them?</p>
      </div>
      <div className="mt-6 space-y-3">
        {overview.resume?.readable ? (
          <OptionCard
            icon={<Wand2 />}
            title="Auto-fill from my resume"
            text="We read your uploaded resume — you review everything before saving."
            primary
            onClick={() => {
              later();
              nav.push('autofill');
            }}
          />
        ) : (
          <FilePick accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onPick={upload}>
            <OptionCard icon={uploading ? <UploadCloud className="animate-bounce" /> : <Wand2 />} title={uploading ? 'Uploading…' : 'Auto-fill from my resume'} text="Upload your resume (PDF or DOCX). We fill in the details for you to review." primary />
          </FilePick>
        )}
        <OptionCard
          icon={<GraduationCap />}
          title="Fill in manually"
          text="Start with your education, then projects and skills."
          onClick={() => {
            later();
            nav.push('collection', { name: 'education' });
          }}
        />
      </div>
      <div className="mt-5 flex justify-center gap-6 text-[14px] font-semibold">
        <button onClick={later} className="text-muted">
          Remind me later
        </button>
        <button onClick={never} className="text-faint">
          Don't show again
        </button>
      </div>
    </Sheet>
  );
}

function OptionCard({ icon, title, text, primary, onClick }: { icon: React.ReactNode; title: string; text: string; primary?: boolean; onClick?: () => void }) {
  return (
    <div
      role="button"
      onClick={() => {
        haptic('light');
        onClick?.();
      }}
      className={cn('tap flex items-center gap-4 rounded-[22px] border-2 p-4 text-left', primary ? 'border-blue bg-blue-50/60' : 'border-line bg-white')}
    >
      <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-6', primary ? 'grad-brand text-white' : 'bg-soft text-ink')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-bold text-ink">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-muted">{text}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-faint" />
    </div>
  );
}

export function CandidateInterviews() {
  const { data, loading, error, reload } = useApi<{ interviews: (Interview & { jobTitle: string; company: string })[] }>('/candidate/interviews');
  useLive(['notification'], () => reload());
  const list = data?.interviews || [];
  const upcoming = list.filter((i) => i.status === 'invited' || i.status === 'scheduled');
  const past = list.filter((i) => i.status === 'completed' || i.status === 'cancelled');
  return (
    <Screen title="Interviews" large onRefresh={reload}>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : !list.length ? (
        <Empty icon={<Calendar />} title="No interviews yet" text="When a recruiter invites you, the date, time and meeting link appear here." />
      ) : (
        <>
          {upcoming.length > 0 && (
            <Section title="Upcoming">
              <div className="space-y-3">
                {upcoming.map((i, n) => (
                  <Reveal key={i.id} i={n}>
                    <InterviewCard i={i} />
                  </Reveal>
                ))}
              </div>
            </Section>
          )}
          {past.length > 0 && (
            <Section title="Past">
              <div className="space-y-3 opacity-80">
                {past.map((i, n) => (
                  <Reveal key={i.id} i={n}>
                    <InterviewCard i={i} />
                  </Reveal>
                ))}
              </div>
            </Section>
          )}
        </>
      )}
      <p className="mt-6 text-center text-[12px] text-faint">{list.length ? `Last updated ${fmtDate(new Date().toISOString())}` : ''}</p>
    </Screen>
  );
}
