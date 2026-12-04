import { getDb, id, now, toJson } from '../db/index.js';
import { config } from '../config.js';
import { pushToUser } from '../lib/supabase.js';
import { sendPush } from '../lib/push.js';

export async function logActivity(userId: string, type: string, message: string, meta?: unknown) {
  const db = await getDb();
  await db.run(`INSERT INTO activities (id, user_id, type, message, meta, created_at) VALUES ($1,$2,$3,$4,$5,$6)`, [id(), userId, type, message, toJson(meta ?? {}), now()]);
}

export async function notify(userId: string, type: string, title: string, body: string, data?: unknown, opts: { email?: boolean } = { email: true }) {
  const db = await getDb();
  await db.run(`INSERT INTO notifications (id, user_id, type, title, body, data, is_read, created_at) VALUES ($1,$2,$3,$4,$5,$6,0,$7)`, [
    id(), userId, type, title, body, toJson(data ?? {}), now(),
  ]);
  await pushToUser(userId, 'notification', { type });
  // Phone push (only when Firebase is configured); never delays or breaks the request.
  void sendPush(userId, title, body, { type, ...((data as Record<string, unknown>) || {}) });
  if (opts.email) {
    const u = await db.get<{ email: string; full_name: string }>(`SELECT email, full_name FROM users WHERE id = $1`, [userId]);
    if (u) await sendEmail(u.email, `Hiremind: ${title}`, `Hi ${u.full_name},\n\n${body}\n\nOpen Hiremind to view details: ${config.clientUrl}\n\n— Hiremind`);
  }
}

let transporter: any = null;

/**
 * Email architecture: every email is recorded in `email_outbox`. If SMTP is configured,
 * it is delivered with nodemailer; otherwise it is logged (status "logged") (no SMTP configured).
 */
export async function sendEmail(to: string, subject: string, body: string) {
  const db = await getDb();
  let status = 'logged';
  let provider = 'console';
  let error: string | null = null;
  if (config.smtp.host) {
    provider = 'smtp';
    try {
      if (!transporter) {
        const nodemailer = (await import('nodemailer')).default;
        transporter = nodemailer.createTransport({
          host: config.smtp.host,
          port: config.smtp.port,
          secure: config.smtp.port === 465,
          auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
        });
      }
      await transporter.sendMail({ from: config.smtp.from, to, subject, text: body });
      status = 'sent';
    } catch (e: any) {
      status = 'failed';
      error = String(e?.message || e).slice(0, 500);
    }
  } else if (process.env.NODE_ENV !== 'test' && !process.env.QUIET_EMAIL) {
    console.log(`\n📧 [email:outbox] To: ${to}\n   Subject: ${subject}\n   ${body.split('\n').join('\n   ')}\n`);
  }
  await db.run(`INSERT INTO email_outbox (id, to_email, subject, body, status, provider, error, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [
    id(), to, subject, body, status, provider, error, now(),
  ]);
  return { status, provider };
}

export const STATUS_FLOW = ['matched', 'shortlisted', 'interview_invited', 'interview_scheduled', 'interview_completed', 'selected', 'rejected'] as const;
export type PipelineStatus = (typeof STATUS_FLOW)[number];

export const STATUS_LABEL: Record<PipelineStatus, string> = {
  matched: 'Matched',
  shortlisted: 'Shortlisted',
  interview_invited: 'Interview Invited',
  interview_scheduled: 'Interview Scheduled',
  interview_completed: 'Interview Completed',
  selected: 'Selected',
  rejected: 'Rejected',
};

/** Candidate-facing message for each status change. Scores and internal notes are never included. */
export function statusMessage(status: PipelineStatus, ctx: { jobTitle: string; company?: string | null; extra?: string }) {
  const at = ctx.company ? ` at ${ctx.company}` : '';
  switch (status) {
    case 'shortlisted':
      return { type: 'shortlisted', title: 'You have been shortlisted', body: `Good news! A recruiter${at} has shortlisted you for the ${ctx.jobTitle} role.` };
    case 'interview_invited':
      return { type: 'interview_invitation', title: 'You have received an interview invitation', body: `You are invited to interview for ${ctx.jobTitle}${at}. ${ctx.extra || 'The recruiter will share the schedule shortly.'}` };
    case 'interview_scheduled':
      return { type: 'interview_scheduled', title: 'Your interview has been scheduled', body: `Your interview for ${ctx.jobTitle}${at} is scheduled. ${ctx.extra || ''}`.trim() };
    case 'interview_completed':
      return { type: 'status_update', title: 'Your recruitment status has been updated', body: `Your interview for ${ctx.jobTitle}${at} is marked as completed. The recruiter will update you on the outcome.` };
    case 'selected':
      return { type: 'selected', title: 'Congratulations! You have been selected', body: `You have been selected for the ${ctx.jobTitle} role${at}. The recruiter will contact you with next steps.` };
    case 'rejected':
      return { type: 'rejected', title: 'Your recruitment status has been updated', body: `Thank you for your interest in ${ctx.jobTitle}${at}. The recruiter has decided not to move forward at this time. Keep your profile updated for future matches.` };
    default:
      return { type: 'status_update', title: 'Your recruitment status has been updated', body: `Your status for ${ctx.jobTitle}${at} has been updated.` };
  }
}
