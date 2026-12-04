/**
 * Real-time candidate ↔ recruiter messaging.
 * - Recruiters can start a conversation with any visible candidate.
 * - Candidates can reply in conversations a recruiter started.
 * - Every new message triggers a Supabase Realtime signal to the other participant, whose
 *   client then refetches through this authenticated API (payloads never carry message text).
 */
import { Router } from 'express';
import { z } from 'zod';
import { getDb, id, now } from '../db/index.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, uid, type AuthedRequest } from '../middleware/auth.js';
import { pushToUser } from '../lib/supabase.js';
import { sendPush } from '../lib/push.js';
import { notify } from '../services/notify.js';

const r = Router();
r.use(requireAuth);

const role = (req: any) => (req as AuthedRequest).user.role;

async function ownedConversation(convId: string, me: string) {
  const db = await getDb();
  const c = await db.get(`SELECT * FROM conversations WHERE id = $1`, [convId]);
  if (!c || (c.recruiter_id !== me && c.candidate_id !== me)) throw new HttpError(404, 'Conversation not found');
  return c;
}

r.get(
  '/conversations',
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    const mine = role(req) === 'recruiter' ? 'recruiter_id' : 'candidate_id';
    const other = role(req) === 'recruiter' ? 'candidate_id' : 'recruiter_id';
    const rows = await db.all(
      `SELECT c.*, u.full_name AS other_name, u.id AS other_id, cp.avatar_path AS other_avatar, cp.headline AS other_headline, rp.company AS other_company,
              (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_body,
              (SELECT sender_id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
              (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
         FROM conversations c JOIN users u ON u.id = c.${other}
         LEFT JOIN candidate_profiles cp ON cp.user_id = u.id LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id
        WHERE c.${mine} = $1 ORDER BY c.last_message_at DESC`,
      [me]
    );
    res.json({
      conversations: rows.map((c) => ({
        id: c.id,
        subject: c.subject,
        other: { id: c.other_id, name: c.other_name, avatarPath: c.other_avatar, headline: c.other_headline, company: c.other_company },
        lastMessage: c.last_body ? { body: String(c.last_body).slice(0, 140), mine: c.last_sender === me } : null,
        unread: Number(c.unread || 0),
        lastMessageAt: c.last_message_at,
      })),
    });
  })
);

r.get(
  '/unread-count',
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    const row = await db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id
        WHERE (c.recruiter_id = $1 OR c.candidate_id = $1) AND m.sender_id <> $1 AND m.read_at IS NULL`,
      [me]
    );
    res.json({ unread: Number(row?.n || 0) });
  })
);

r.get(
  '/conversations/:id',
  ah(async (req, res) => {
    const me = uid(req);
    const c = await ownedConversation(req.params.id, me);
    const db = await getDb();
    const msgs = await db.all(`SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at LIMIT 500`, [c.id]);
    const otherId = c.recruiter_id === me ? c.candidate_id : c.recruiter_id;
    const other = await db.get(
      `SELECT u.id, u.full_name, u.role, cp.avatar_path, cp.headline, rp.company, rp.designation FROM users u
         LEFT JOIN candidate_profiles cp ON cp.user_id = u.id LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id WHERE u.id = $1`,
      [otherId]
    );
    res.json({
      conversation: { id: c.id, subject: c.subject, createdAt: c.created_at },
      other: other ? { id: other.id, name: other.full_name, role: other.role, avatarPath: other.avatar_path, headline: other.headline, company: other.company, designation: other.designation } : null,
      messages: msgs.map((m) => ({ id: m.id, body: m.body, mine: m.sender_id === me, createdAt: m.created_at, readAt: m.read_at })),
    });
  })
);

r.post(
  '/conversations',
  ah(async (req, res) => {
    const me = uid(req);
    if (role(req) === 'candidate') {
      // Candidates may write first to a recruiter who has shortlisted / invited them.
      const b = z.object({ recruiterId: z.string().min(1), body: z.string().trim().min(1, 'Write a message').max(4000) }).parse(req.body);
      const db = await getDb();
      const link = await db.get(
        `SELECT mr.id FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id WHERE mr.candidate_id = $1 AND s.recruiter_id = $2 AND mr.status <> 'matched'`,
        [me, b.recruiterId]
      );
      if (!link) throw new HttpError(403, 'You can message recruiters who have shortlisted you');
      const convId = await ensureConversation(b.recruiterId, me);
      await sendMessage(convId, me, b.recruiterId, b.body, req);
      return res.status(201).json({ conversationId: convId });
    }
    const b = z.object({ candidateId: z.string().min(1), subject: z.string().trim().max(120).optional(), body: z.string().trim().min(1, 'Write a message').max(4000) }).parse(req.body);
    const db = await getDb();
    const cand = await db.get(`SELECT u.id, u.full_name, p.visibility FROM users u LEFT JOIN candidate_profiles p ON p.user_id = u.id WHERE u.id = $1 AND u.role = 'candidate'`, [b.candidateId]);
    if (!cand) throw new HttpError(404, 'Candidate not found');
    if (cand.visibility === 'hidden') throw new HttpError(403, 'This candidate has hidden their profile');
    const convId = await ensureConversation(me, b.candidateId, b.subject);
    await sendMessage(convId, me, b.candidateId, b.body, req);
    res.status(201).json({ conversationId: convId });
  })
);

r.post(
  '/conversations/:id/messages',
  ah(async (req, res) => {
    const me = uid(req);
    const c = await ownedConversation(req.params.id, me);
    const { body } = z.object({ body: z.string().trim().min(1, 'Write a message').max(4000) }).parse(req.body);
    const to = c.recruiter_id === me ? c.candidate_id : c.recruiter_id;
    const msg = await sendMessage(c.id, me, to, body, req);
    res.status(201).json({ message: msg });
  })
);

r.post(
  '/conversations/:id/read',
  ah(async (req, res) => {
    const me = uid(req);
    const c = await ownedConversation(req.params.id, me);
    const db = await getDb();
    const out = await db.run(`UPDATE messages SET read_at = $1 WHERE conversation_id = $2 AND sender_id <> $3 AND read_at IS NULL`, [now(), c.id, me]);
    if (out.changes) {
      const other = c.recruiter_id === me ? c.candidate_id : c.recruiter_id;
      await pushToUser(other, 'message_read', { conversationId: c.id });
      await pushToUser(me, 'message_read', { conversationId: c.id });
    }
    res.json({ ok: true });
  })
);

export async function sendMessage(convId: string, from: string, to: string, body: string, req: any, opts: { type?: string; title?: string; forceNotify?: boolean } = {}) {
  const db = await getDb();
  const ts = now();
  const mid = id();
  await db.run(`INSERT INTO messages (id, conversation_id, sender_id, body, created_at) VALUES ($1,$2,$3,$4,$5)`, [mid, convId, from, body, ts]);
  await db.run(`UPDATE conversations SET last_message_at = $1 WHERE id = $2`, [ts, convId]);
  // Email + in-app notification only when the recipient has no other unread messages in this thread (avoids spam).
  const unread = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM messages WHERE conversation_id = $1 AND sender_id = $2 AND read_at IS NULL`, [convId, from]);
  const sender = (req as AuthedRequest).user;
  let fromLabel = sender.name;
  if (sender.role === 'recruiter') {
    const rp = await db.get(`SELECT company FROM recruiter_profiles WHERE user_id = $1`, [from]);
    if (rp?.company) fromLabel = `${sender.name} (${rp.company})`;
  }
  if (opts.forceNotify || Number(unread?.n || 0) <= 1) {
    await notify(to, opts.type || (sender.role === 'recruiter' ? 'recruiter_message' : 'candidate_message'), opts.title || `New message from ${fromLabel}`, body.slice(0, 280), { conversationId: convId });
  } else {
    // Later messages in the same unread thread: phone push only (no e-mail, no extra list entry).
    void sendPush(to, fromLabel, body.slice(0, 280), { type: 'message', conversationId: convId });
  }
  await pushToUser(to, 'message', { conversationId: convId });
  await pushToUser(from, 'message', { conversationId: convId });
  return { id: mid, body, mine: true, createdAt: ts, readAt: null };
}

/** Find or create the recruiter↔candidate conversation. */
export async function ensureConversation(recruiterId: string, candidateId: string, subject?: string) {
  const db = await getDb();
  const existing = await db.get(`SELECT id FROM conversations WHERE recruiter_id = $1 AND candidate_id = $2`, [recruiterId, candidateId]);
  if (existing) return existing.id as string;
  const cid = id();
  const ts = now();
  await db.run(`INSERT INTO conversations (id, recruiter_id, candidate_id, subject, created_at, last_message_at) VALUES ($1,$2,$3,$4,$5,$5)`, [cid, recruiterId, candidateId, subject || null, ts]);
  return cid;
}

export default r;
