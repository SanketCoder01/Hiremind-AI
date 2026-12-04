import { Router } from 'express';
import { z } from 'zod';
import { getDb, id, now, toJson, fromJson } from '../db/index.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole, uid } from '../middleware/auth.js';
import { loadBundles, profileCompletion } from '../services/candidates.js';
import { logActivity } from '../services/notify.js';
import { canonicalSkill, skillDef, SKILL_CATEGORIES } from '../ai/taxonomy.js';
import { detectHiddenSkills } from '../ai/evidence.js';
import { assertFileContent, deleteStoredFile, extractText, sendStoredFile, storeFile, uploadImage, uploadResume } from '../lib/files.js';
import { pushToRecruiters } from '../lib/supabase.js';
import { STATUS_LABEL, type PipelineStatus } from '../services/notify.js';

import { getPlacement } from '../services/placement.js';
import { verifyCandidateLinks } from '../services/linkcheck.js';
import { parseResume } from '../ai/resumeParser.js';
const r = Router();
r.use(requireAuth, requireRole('candidate'));

const url = z.union([z.literal(''), z.string().trim().url('Enter a valid URL starting with http(s)://').max(400)]).optional().nullable();
const optStr = (max = 200) => z.string().trim().max(max).optional().nullable();
const ym = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, 'Use YYYY-MM format')]).optional().nullable();
const strList = z.array(z.string().trim().min(1).max(60)).max(40).default([]);

async function loadSelf(userId: string) {
  const [b] = await loadBundles({ ids: [userId], includeHidden: true });
  if (!b) throw new HttpError(404, 'Profile not found');
  return b;
}

// ---------- Overview ----------
r.get(
  '/overview',
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    const b = await loadSelf(me);
    const p = await db.get(`SELECT * FROM candidate_profiles WHERE user_id = $1`, [me]);
    const completion = profileCompletion({ ...b, resumeName: p?.resume_name });
    const activities = await db.all(`SELECT * FROM activities WHERE user_id = $1 ORDER BY created_at DESC LIMIT 12`, [me]);
    const notifications = await db.all(`SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`, [me]);
    const unread = await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND is_read = 0`, [me]);
    const applications = await candidateApplications(me);
    const interviews = await db.all(
      `SELECT i.*, s.requirements_snapshot, rp.company FROM interviews i JOIN match_results mr ON mr.id = i.match_result_id JOIN shortlists s ON s.id = mr.shortlist_id
         LEFT JOIN recruiter_profiles rp ON rp.user_id = i.recruiter_id WHERE i.candidate_id = $1 AND i.status IN ('invited','scheduled') ORDER BY i.scheduled_date`,
      [me]
    );
    const placement = await getPlacement(me);
    res.json({
      name: b.fullName,
      completion,
      placement,
      // Used by the "fill your profile" popup (auto-fill from resume or manually).
      resume: { uploaded: !!p?.resume_name, readable: !!(p?.resume_text && String(p.resume_text).length > 50) },
      counts: { skills: b.skills.length, projects: b.projects.length, internships: b.internships.length, certifications: b.certifications.length, education: b.education.length },
      visibility: p?.visibility || 'visible',
      notifyOnDiscovery: !!p?.notify_on_discovery,
      activities: activities.map(mapActivity),
      notifications: notifications.map(mapNotification),
      unread: Number(unread?.n || 0),
      applications,
      interviews: interviews.map((i) => ({ ...mapInterview(i), jobTitle: fromJson<any>(i.requirements_snapshot, {}).jobTitle, company: i.company })),
      hiddenSkills: detectHiddenSkills(b),
      // Simple numbers for the dashboard charts.
      charts: {
        profileMix: [
          { name: 'Projects', value: b.projects.length },
          { name: 'Internships', value: b.internships.length },
          { name: 'Certifications', value: b.certifications.length },
          { name: 'Skills', value: b.skills.length },
          { name: 'Education', value: b.education.length },
        ],
        skillsByCategory: Object.entries(
          b.skills.reduce<Record<string, number>>((m, sk) => {
            const k = sk.category || 'Other';
            m[k] = (m[k] || 0) + 1;
            return m;
          }, {})
        ).map(([name, value]) => ({ name, value })),
        applicationsByStatus: Object.entries(
          applications.reduce<Record<string, number>>((m, a) => {
            m[a.statusLabel] = (m[a.statusLabel] || 0) + 1;
            return m;
          }, {})
        ).map(([name, value]) => ({ name, value })),
      },
    });
  })
);

// ---------- GitHub evidence check (candidate checks their own links) ----------
r.post(
  '/verify-links',
  ah(async (req, res) => {
    const me = uid(req);
    const out = await verifyCandidateLinks(me);
    await logActivity(me, 'profile_updated', 'Checked GitHub and project links');
    await pushToRecruiters('candidates_changed', { reason: 'links' });
    res.json(out);
  })
);

// ---------- Open to more offers (after being placed) ----------
r.put(
  '/offers',
  ah(async (req, res) => {
    const me = uid(req);
    const b = z.object({ openToOffers: z.boolean() }).parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE candidate_profiles SET open_to_offers=$1, updated_at=$2 WHERE user_id=$3`, [b.openToOffers ? 1 : 0, now(), me]);
    await logActivity(me, 'privacy', b.openToOffers ? 'Marked as open to more offers' : 'Marked as not looking for more offers');
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.json({ ok: true, placement: await getPlacement(me) });
  })
);

export const mapActivity = (a: any) => ({ id: a.id, type: a.type, message: a.message, meta: fromJson(a.meta, {}), createdAt: a.created_at });
export const mapNotification = (n: any) => ({ id: n.id, type: n.type, title: n.title, body: n.body, data: fromJson(n.data, {}), read: !!n.is_read, createdAt: n.created_at });
export const mapInterview = (i: any) => ({
  id: i.id, matchId: i.match_result_id, candidateId: i.candidate_id, date: i.scheduled_date, time: i.scheduled_time, durationMin: i.duration_min,
  mode: i.mode, meetingLink: i.meeting_link, location: i.location, status: i.status, createdAt: i.created_at, updatedAt: i.updated_at,
});

/** Candidate-facing view of their recruitment statuses (no scores, internal notes or feedback). */
async function candidateApplications(me: string) {
  const db = await getDb();
  const rows = await db.all(
    `SELECT mr.id, mr.status, mr.updated_at, s.requirements_snapshot, s.recruiter_id, rp.company, rp.designation, u.full_name AS recruiter_name,
            (SELECT MIN(h.created_at) FROM status_history h WHERE h.match_result_id = mr.id) AS since
       FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id
       JOIN users u ON u.id = s.recruiter_id LEFT JOIN recruiter_profiles rp ON rp.user_id = s.recruiter_id
      WHERE mr.candidate_id = $1 AND mr.status <> 'matched' ORDER BY mr.updated_at DESC`,
    [me]
  );
  const out = [];
  for (const row of rows) {
    const hist = await db.all(`SELECT to_status, created_at FROM status_history WHERE match_result_id = $1 ORDER BY created_at`, [row.id]);
    const snap = fromJson<any>(row.requirements_snapshot, {});
    out.push({
      id: row.id,
      jobTitle: snap.jobTitle || 'Role',
      employmentType: snap.employmentType || [],
      company: row.company,
      recruiter: { id: row.recruiter_id, name: row.recruiter_name, designation: row.designation },
      status: row.status,
      statusLabel: STATUS_LABEL[row.status as PipelineStatus],
      since: row.since,
      updatedAt: row.updated_at,
      history: hist.map((h) => ({ status: h.to_status, label: STATUS_LABEL[h.to_status as PipelineStatus], at: h.created_at })),
    });
  }
  return out;
}

r.get('/applications', ah(async (req, res) => res.json({ applications: await candidateApplications(uid(req)) })));

/** Load one of MY applications. Only shortlists where a recruiter has acted on me are visible. */
async function ownApplication(matchId: string, me: string) {
  const db = await getDb();
  const row = await db.get(
    `SELECT mr.*, s.recruiter_id, s.jd_id, s.requirements_snapshot, s.created_at AS shortlisted_from
       FROM match_results mr JOIN shortlists s ON s.id = mr.shortlist_id WHERE mr.id = $1`,
    [matchId]
  );
  if (!row || row.candidate_id !== me || row.status === 'matched') throw new HttpError(404, 'Application not found');
  return row;
}

r.get(
  '/applications/:id',
  ah(async (req, res) => {
    const me = uid(req);
    const row = await ownApplication(req.params.id, me);
    const db = await getDb();
    const snap = fromJson<any>(row.requirements_snapshot, {});
    const jd = await db.get(`SELECT title, raw_text, file_name, file_path, created_at FROM jds WHERE id = $1`, [row.jd_id]);
    const rec = await db.get(
      `SELECT u.id, u.full_name, u.email, rp.company, rp.designation, rp.phone, rp.city, rp.state, rp.website, rp.linkedin_url, rp.industry, rp.about
         FROM users u LEFT JOIN recruiter_profiles rp ON rp.user_id = u.id WHERE u.id = $1`,
      [row.recruiter_id]
    );
    const hist = await db.all(`SELECT from_status, to_status, created_at FROM status_history WHERE match_result_id = $1 ORDER BY created_at`, [row.id]);
    const interviews = await db.all(`SELECT * FROM interviews WHERE match_result_id = $1 ORDER BY created_at DESC`, [row.id]);
    const conv = await db.get(`SELECT id FROM conversations WHERE recruiter_id = $1 AND candidate_id = $2`, [row.recruiter_id, me]);
    // How the candidate's own profile compared with the JD — requirement statuses only, no scores.
    const results = fromJson<any[]>(row.requirement_results, []);
    res.json({
      application: {
        id: row.id,
        status: row.status,
        statusLabel: STATUS_LABEL[row.status as PipelineStatus],
        updatedAt: row.updated_at,
        history: hist.map((h) => ({ from: h.from_status, to: h.to_status, label: STATUS_LABEL[h.to_status as PipelineStatus], at: h.created_at })),
      },
      job: {
        title: snap.jobTitle || jd?.title || 'Role',
        summary: snap.summary || '',
        employmentType: snap.employmentType || [],
        responsibilities: snap.responsibilities || [],
        requirements: (snap.requirements || []).map((q: any) => ({ id: q.id, label: q.label, priority: q.priority, category: q.category })),
        text: jd?.raw_text || '',
        fileName: jd?.file_path ? jd.file_name : null,
        postedAt: jd?.created_at || null,
      },
      recruiter: rec
        ? {
            id: rec.id, name: rec.full_name, email: rec.email, company: rec.company, designation: rec.designation, phone: rec.phone,
            city: rec.city, state: rec.state, website: rec.website, linkedinUrl: rec.linkedin_url, industry: rec.industry, about: rec.about,
          }
        : null,
      interviews: interviews.map(mapInterview),
      conversationId: conv?.id || null,
      myMatch: results.map((x) => ({ label: x.label, priority: x.priority, category: x.category, status: x.status, satisfied: !!x.satisfied, explanation: x.explanation })),
    });
  })
);

r.get(
  '/applications/:id/jd-file',
  ah(async (req, res) => {
    const row = await ownApplication(req.params.id, uid(req));
    const db = await getDb();
    const jd = await db.get(`SELECT file_name, file_path FROM jds WHERE id = $1`, [row.jd_id]);
    if (!jd?.file_path) throw new HttpError(404, 'The recruiter pasted this JD as text; there is no file to download');
    await sendStoredFile(res, 'jds', jd.file_path, jd.file_name || 'job-description');
  })
);

r.get(
  '/activities',
  ah(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(`SELECT * FROM activities WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`, [uid(req)]);
    res.json({ activities: rows.map(mapActivity) });
  })
);

// ---------- Profile ----------
r.get(
  '/profile',
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    const u = await db.get(`SELECT full_name, email, email_verified FROM users WHERE id = $1`, [me]);
    if (!u) throw new HttpError(404, 'Account not found');
    const p = (await db.get(`SELECT * FROM candidate_profiles WHERE user_id = $1`, [me])) || {};
    const pref = await db.get(`SELECT * FROM candidate_preferences WHERE user_id = $1`, [me]);
    res.json({
      profile: {
        fullName: u.full_name, email: u.email, emailVerified: !!u.email_verified, phone: p.phone || '', gender: p.gender || '', dateOfBirth: p.date_of_birth || '',
        city: p.city || '', state: p.state || '', country: p.country || 'India', preferredLocation: p.preferred_location || '', summary: p.summary || '',
        employmentStatus: p.employment_status || '', headline: p.headline || '', avatarPath: p.avatar_path || null,
        githubUrl: p.github_url || '', linkedinUrl: p.linkedin_url || '', portfolioUrl: p.portfolio_url || '', otherLinks: fromJson(p.other_links, []),
        resumeName: p.resume_name || null, resumeReadable: !!(p.resume_text && p.resume_text.length > 50), visibility: p.visibility || 'visible', notifyOnDiscovery: !!p.notify_on_discovery,
        openToOffers: p.open_to_offers === undefined || p.open_to_offers === null ? true : Number(p.open_to_offers) === 1,
      },
      preferences: {
        preferredStates: fromJson(pref?.preferred_states, []), preferredCities: fromJson(pref?.preferred_cities, []),
        workModes: fromJson(pref?.work_modes, []), jobTypes: fromJson(pref?.job_types, []), openToRelocate: !!pref?.open_to_relocate,
      },
    });
  })
);

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9 -]{7,15}$/, 'Enter a valid phone number')]).optional().nullable(),
  gender: z.enum(['', 'female', 'male', 'non-binary', 'prefer-not-to-say']).optional().nullable(),
  dateOfBirth: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional().nullable(),
  city: z.string().trim().min(1, 'City is required').max(80),
  state: z.string().trim().min(1, 'State is required').max(80),
  country: z.string().trim().max(80).default('India'),
  preferredLocation: optStr(120),
  summary: optStr(1500),
  employmentStatus: optStr(80),
  headline: optStr(120),
});

r.put(
  '/profile',
  ah(async (req, res) => {
    const me = uid(req);
    const b = profileSchema.parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE users SET full_name = $1 WHERE id = $2`, [b.fullName, me]);
    await db.run(
      `UPDATE candidate_profiles SET phone=$1, gender=$2, date_of_birth=$3, city=$4, state=$5, country=$6, preferred_location=$7, summary=$8, employment_status=$9, headline=$10, updated_at=$11 WHERE user_id=$12`,
      [b.phone || null, b.gender || null, b.dateOfBirth || null, b.city, b.state, b.country, b.preferredLocation || null, b.summary || null, b.employmentStatus || null, b.headline || null, now(), me]
    );
    await logActivity(me, 'profile_updated', 'Profile details updated');
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.json({ ok: true });
  })
);

r.put(
  '/links',
  ah(async (req, res) => {
    const me = uid(req);
    const b = z
      .object({ githubUrl: url, linkedinUrl: url, portfolioUrl: url, otherLinks: z.array(z.object({ label: z.string().trim().min(1).max(60), url: z.string().trim().url() })).max(10).default([]) })
      .parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE candidate_profiles SET github_url=$1, linkedin_url=$2, portfolio_url=$3, other_links=$4, updated_at=$5, github_check=NULL WHERE user_id=$6`, [
      b.githubUrl || null, b.linkedinUrl || null, b.portfolioUrl || null, toJson(b.otherLinks), now(), me,
    ]);
    await logActivity(me, 'profile_updated', 'Portfolio & external links updated');
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.json({ ok: true });
  })
);

r.put(
  '/privacy',
  ah(async (req, res) => {
    const me = uid(req);
    const b = z.object({ visibility: z.enum(['visible', 'hidden']), notifyOnDiscovery: z.boolean() }).parse(req.body);
    const db = await getDb();
    await db.run(`UPDATE candidate_profiles SET visibility=$1, notify_on_discovery=$2, updated_at=$3 WHERE user_id=$4`, [b.visibility, b.notifyOnDiscovery ? 1 : 0, now(), me]);
    await logActivity(me, 'privacy', `Profile visibility set to ${b.visibility}`);
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.json({ ok: true });
  })
);

r.put(
  '/preferences',
  ah(async (req, res) => {
    const me = uid(req);
    const b = z
      .object({
        preferredStates: strList,
        preferredCities: strList,
        workModes: z.array(z.enum(['remote', 'hybrid', 'onsite'])).default([]),
        jobTypes: z.array(z.enum(['Full-time', 'Part-time', 'Internship', 'Contract'])).default([]),
        openToRelocate: z.boolean().default(false),
      })
      .parse(req.body);
    const db = await getDb();
    const exists = await db.get(`SELECT user_id FROM candidate_preferences WHERE user_id = $1`, [me]);
    const vals = [toJson(b.preferredStates), toJson(b.preferredCities), toJson(b.workModes), toJson(b.jobTypes), b.openToRelocate ? 1 : 0, now(), me];
    if (exists) await db.run(`UPDATE candidate_preferences SET preferred_states=$1, preferred_cities=$2, work_modes=$3, job_types=$4, open_to_relocate=$5, updated_at=$6 WHERE user_id=$7`, vals);
    else await db.run(`INSERT INTO candidate_preferences (preferred_states, preferred_cities, work_modes, job_types, open_to_relocate, updated_at, user_id) VALUES ($1,$2,$3,$4,$5,$6,$7)`, vals);
    await logActivity(me, 'profile_updated', 'Job preferences updated');
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.json({ ok: true });
  })
);

// ---------- Avatar & resume ----------
r.post(
  '/avatar',
  uploadImage.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose an image to upload');
    const me = uid(req);
    const db = await getDb();
    const old = await db.get(`SELECT avatar_path FROM candidate_profiles WHERE user_id = $1`, [me]);
    const name = await storeFile('avatars', req.file.originalname, req.file.buffer);
    await db.run(`UPDATE candidate_profiles SET avatar_path=$1, updated_at=$2 WHERE user_id=$3`, [name, now(), me]);
    await deleteStoredFile('avatars', old?.avatar_path);
    res.json({ avatarPath: name });
  })
);
r.delete(
  '/avatar',
  ah(async (req, res) => {
    const db = await getDb();
    const old = await db.get(`SELECT avatar_path FROM candidate_profiles WHERE user_id = $1`, [uid(req)]);
    await db.run(`UPDATE candidate_profiles SET avatar_path=NULL WHERE user_id=$1`, [uid(req)]);
    await deleteStoredFile('avatars', old?.avatar_path);
    res.json({ ok: true });
  })
);
r.post(
  '/resume',
  uploadResume.single('file'),
  ah(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a resume file to upload');
    assertFileContent(req.file.originalname, req.file.buffer);
    const me = uid(req);
    const db = await getDb();
    const old = await db.get(`SELECT resume_path FROM candidate_profiles WHERE user_id = $1`, [me]);
    // Read the resume so the matching engine and recruiter search can use its contents.
    let text = '';
    try {
      text = (await extractText(req.file.buffer, req.file.originalname)).replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, 60000);
    } catch {
      text = '';
    }
    const name = await storeFile('resumes', req.file.originalname, req.file.buffer);
    await db.run(`UPDATE candidate_profiles SET resume_path=$1, resume_name=$2, resume_text=$3, updated_at=$4 WHERE user_id=$5`, [name, req.file.originalname.slice(0, 120), text || null, now(), me]);
    await deleteStoredFile('resumes', old?.resume_path);
    await logActivity(me, 'profile_updated', 'Resume uploaded');
    await pushToRecruiters('candidates_changed', { reason: 'resume' });
    res.json({ resumeName: req.file.originalname, extractedChars: text.length, readable: text.length > 50 });
  })
);
r.get(
  '/resume',
  ah(async (req, res) => {
    const db = await getDb();
    const p = await db.get(`SELECT resume_path, resume_name FROM candidate_profiles WHERE user_id = $1`, [uid(req)]);
    if (!p?.resume_path) throw new HttpError(404, 'No resume uploaded');
    await sendStoredFile(res, 'resumes', p.resume_path, p.resume_name || 'resume');
  })
);
r.delete(
  '/resume',
  ah(async (req, res) => {
    const db = await getDb();
    const p = await db.get(`SELECT resume_path FROM candidate_profiles WHERE user_id = $1`, [uid(req)]);
    await db.run(`UPDATE candidate_profiles SET resume_path=NULL, resume_name=NULL, resume_text=NULL WHERE user_id=$1`, [uid(req)]);
    await deleteStoredFile('resumes', p?.resume_path);
    await pushToRecruiters('candidates_changed', { reason: 'resume' });
    res.json({ ok: true });
  })
);

// ---------- Generic collections ----------
const year = z.coerce.number().int().min(1970).max(2040);
const collections = {
  education: {
    table: 'education',
    order: 'graduation_year DESC',
    schema: z
      .object({
        degree: z.string().trim().min(2, 'Degree is required').max(80),
        specialization: optStr(120),
        institution: z.string().trim().min(2, 'Institution is required').max(160),
        university: optStr(160),
        startYear: year.optional().nullable(),
        graduationYear: year,
        score: optStr(30),
        coursework: optStr(600),
      })
      .refine((v) => !v.startYear || v.startYear <= v.graduationYear, { message: 'Graduation year must be after start year', path: ['graduationYear'] }),
    map: (b: any) => ({ degree: b.degree, specialization: b.specialization || null, institution: b.institution, university: b.university || null, start_year: b.startYear || null, graduation_year: b.graduationYear, score: b.score || null, coursework: b.coursework || null }),
    label: (b: any) => `education "${b.degree}"`,
  },
  skills: {
    table: 'skills',
    order: 'created_at',
    schema: z.object({
      name: z.string().trim().min(1, 'Skill name is required').max(60),
      category: z.enum(SKILL_CATEGORIES as [string, ...string[]]).optional(),
      proficiency: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).default('intermediate'),
      years: z.coerce.number().min(0).max(40).default(0),
    }),
    map: (b: any) => {
      const name = canonicalSkill(b.name);
      return { name, category: b.category || skillDef(name)?.category || 'Technical Skills', proficiency: b.proficiency, years: b.years };
    },
    label: (b: any) => `skill "${b.name}"`,
  },
  projects: {
    table: 'projects',
    order: 'start_date DESC',
    schema: z
      .object({
        title: z.string().trim().min(2, 'Project title is required').max(120),
        description: z.string().trim().min(20, 'Describe the project in at least 20 characters').max(3000),
        technologies: strList,
        skillsDemonstrated: strList,
        startDate: ym,
        endDate: ym,
        githubUrl: url,
        liveUrl: url,
        demoUrl: url,
        images: z.array(z.string().url()).max(6).default([]),
      })
      .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, { message: 'End date must be after start date', path: ['endDate'] }),
    map: (b: any) => ({
      title: b.title, description: b.description, technologies: toJson(b.technologies.map(canonicalSkill)), skills_demonstrated: toJson(b.skillsDemonstrated.map(canonicalSkill)),
      start_date: b.startDate || null, end_date: b.endDate || null, github_url: b.githubUrl || null, live_url: b.liveUrl || null, demo_url: b.demoUrl || null, images: toJson(b.images),
    }),
    label: (b: any) => `project "${b.title}"`,
  },
  internships: {
    table: 'internships',
    order: 'start_date DESC',
    schema: z
      .object({
        organization: z.string().trim().min(2, 'Organization is required').max(120),
        role: z.string().trim().min(2, 'Role is required').max(120),
        kind: z.enum(['internship', 'full-time', 'part-time', 'freelance']).default('internship'),
        startDate: z.string().regex(/^\d{4}-\d{2}/, 'Start date is required (YYYY-MM)'),
        endDate: ym,
        responsibilities: optStr(3000),
        technologies: strList,
        achievements: optStr(1500),
        links: z.array(z.string().trim().url()).max(5).default([]),
      })
      .refine((v) => !v.endDate || v.startDate <= v.endDate, { message: 'End date must be after start date', path: ['endDate'] }),
    map: (b: any) => ({
      organization: b.organization, role: b.role, kind: b.kind, start_date: b.startDate, end_date: b.endDate || null, responsibilities: b.responsibilities || null,
      technologies: toJson(b.technologies.map(canonicalSkill)), achievements: b.achievements || null, links: toJson(b.links),
    }),
    label: (b: any) => `${b.kind === 'internship' ? 'internship' : 'experience'} at ${b.organization}`,
  },
  certifications: {
    table: 'certifications',
    order: 'issue_date DESC',
    schema: z.object({
      name: z.string().trim().min(2, 'Certification name is required').max(160),
      issuer: z.string().trim().min(2, 'Issuing organization is required').max(120),
      issueDate: ym,
      credentialId: optStr(80),
      verificationUrl: url,
    }),
    map: (b: any) => ({ name: b.name, issuer: b.issuer, issue_date: b.issueDate || null, credential_id: b.credentialId || null, verification_url: b.verificationUrl || null }),
    label: (b: any) => `certification "${b.name}"`,
  },
} as const;

type CollKey = keyof typeof collections;
const camel = (row: any) => {
  const o: any = {};
  for (const [k, v] of Object.entries(row)) {
    if (k === 'user_id') continue;
    const ck = k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    o[ck] = ['technologies', 'skills_demonstrated', 'images', 'links'].includes(k) ? fromJson(v, []) : k === 'link_check' ? fromJson(v, null) : v;
  }
  return o;
};
const getColl = (name: string) => {
  if (!(name in collections)) throw new HttpError(404, 'Unknown section');
  return collections[name as CollKey];
};
const activityType: Record<CollKey, string> = { education: 'education_added', skills: 'skill_added', projects: 'project_added', internships: 'internship_added', certifications: 'certification_added' };

// ---------- Resume auto-fill ----------
// Suggests profile entries from the uploaded resume. Nothing is saved until the candidate confirms.
r.get(
  '/resume/autofill',
  ah(async (req, res) => {
    const me = uid(req);
    const db = await getDb();
    const p = await db.get(`SELECT resume_text, resume_name, summary, github_url, linkedin_url, portfolio_url FROM candidate_profiles WHERE user_id = $1`, [me]);
    if (!p?.resume_name) throw new HttpError(404, 'Upload your resume first.');
    if (!p.resume_text || p.resume_text.length < 50) throw new HttpError(422, 'We could not read text from this resume (it may be a scanned image). Upload a PDF or DOCX with selectable text.');
    const s = parseResume(p.resume_text);
    const b = await loadSelf(me);
    const lower = (x?: string | null) => (x || '').trim().toLowerCase();
    const haveSkills = new Set(b.skills.map((x) => lower(x.name)));
    res.json({
      resumeName: p.resume_name,
      suggestions: {
        skills: s.skills.filter((x) => !haveSkills.has(lower(x))),
        education: s.education.filter((e) => !b.education.some((x) => lower(x.degree) === lower(e.degree) && x.graduationYear === e.graduationYear)),
        projects: s.projects.filter((e) => !b.projects.some((x) => lower(x.title) === lower(e.title))),
        internships: s.internships.filter((e) => !b.internships.some((x) => lower(x.organization) === lower(e.organization) && lower(x.role) === lower(e.role))),
        certifications: s.certifications.filter((e) => !b.certifications.some((x) => lower(x.name) === lower(e.name))),
        links: {
          githubUrl: p.github_url ? undefined : s.links.githubUrl,
          linkedinUrl: p.linkedin_url ? undefined : s.links.linkedinUrl,
          portfolioUrl: p.portfolio_url ? undefined : s.links.portfolioUrl,
        },
        summary: p.summary ? undefined : s.summary,
      },
    });
  })
);

r.post(
  '/resume/autofill/apply',
  ah(async (req, res) => {
    const me = uid(req);
    const body = z
      .object({
        skills: z.array(z.string()).max(60).default([]),
        education: z.array(z.any()).max(10).default([]),
        projects: z.array(z.any()).max(15).default([]),
        internships: z.array(z.any()).max(10).default([]),
        certifications: z.array(z.any()).max(15).default([]),
        links: z.object({ githubUrl: z.string().optional(), linkedinUrl: z.string().optional(), portfolioUrl: z.string().optional() }).default({}),
        summary: z.string().max(1500).optional(),
      })
      .parse(req.body);
    const db = await getDb();
    const added: Record<string, number> = { skills: 0, education: 0, projects: 0, internships: 0, certifications: 0, links: 0, summary: 0 };
    const skipped: { section: string; label: string; reason: string }[] = [];

    const insert = async (name: CollKey, raw: any, label: string) => {
      const c = collections[name];
      const parsed = (c.schema as z.ZodTypeAny).safeParse(raw);
      if (!parsed.success) {
        skipped.push({ section: name, label, reason: parsed.error.issues[0]?.message || 'Missing details' });
        return;
      }
      const row = { id: id(), user_id: me, ...c.map(parsed.data), created_at: now() };
      const cols = Object.keys(row);
      await db.run(`INSERT INTO ${c.table} (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')})`, Object.values(row));
      added[name]++;
    };

    const have = new Set((await db.all(`SELECT LOWER(name) AS n FROM skills WHERE user_id = $1`, [me])).map((x: any) => x.n));
    for (const sk of body.skills) {
      const canon = canonicalSkill(sk);
      if (have.has(canon.toLowerCase())) continue;
      have.add(canon.toLowerCase());
      await insert('skills', { name: canon }, canon);
    }
    for (const e of body.education) await insert('education', e, e?.degree || 'Education');
    for (const p of body.projects) await insert('projects', { technologies: [], skillsDemonstrated: [], ...p }, p?.title || 'Project');
    for (const i of body.internships) await insert('internships', { technologies: [], links: [], ...i }, `${i?.role || 'Role'} at ${i?.organization || '?'}`);
    for (const c of body.certifications) await insert('certifications', c, c?.name || 'Certification');

    const prof = await db.get(`SELECT github_url, linkedin_url, portfolio_url, summary FROM candidate_profiles WHERE user_id = $1`, [me]);
    const okUrl = (u?: string) => !!u && z.string().url().safeParse(u).success;
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (okUrl(body.links.githubUrl) && !prof?.github_url) (sets.push(`github_url=$${sets.length + 1}`), vals.push(body.links.githubUrl), added.links++);
    if (okUrl(body.links.linkedinUrl) && !prof?.linkedin_url) (sets.push(`linkedin_url=$${sets.length + 1}`), vals.push(body.links.linkedinUrl), added.links++);
    if (okUrl(body.links.portfolioUrl) && !prof?.portfolio_url) (sets.push(`portfolio_url=$${sets.length + 1}`), vals.push(body.links.portfolioUrl), added.links++);
    if (body.summary && body.summary.trim().length > 30 && !prof?.summary) (sets.push(`summary=$${sets.length + 1}`), vals.push(body.summary.trim()), added.summary++);
    if (sets.length) await db.run(`UPDATE candidate_profiles SET ${sets.join(', ')}, updated_at=$${sets.length + 1} WHERE user_id=$${sets.length + 2}`, [...vals, now(), me]);

    const total = Object.values(added).reduce((a, b) => a + b, 0);
    if (total) {
      await logActivity(me, 'profile_updated', `Filled ${total} profile item${total === 1 ? '' : 's'} from resume`);
      await pushToRecruiters('candidates_changed', { reason: 'profile' });
    }
    res.json({ added, total, skipped });
  })
);

r.get(
  '/collections/:name',
  ah(async (req, res) => {
    const c = getColl(req.params.name);
    const db = await getDb();
    const rows = await db.all(`SELECT * FROM ${c.table} WHERE user_id = $1 ORDER BY ${c.order}`, [uid(req)]);
    res.json({ items: rows.map(camel) });
  })
);

r.post(
  '/collections/:name',
  ah(async (req, res) => {
    const name = req.params.name as CollKey;
    const c = getColl(name);
    const body = (c.schema as z.ZodTypeAny).parse(req.body);
    const db = await getDb();
    const me = uid(req);
    if (name === 'skills') {
      const canon = canonicalSkill(body.name);
      const dup = await db.get(`SELECT id FROM skills WHERE user_id = $1 AND LOWER(name) = LOWER($2)`, [me, canon]);
      if (dup) throw new HttpError(409, `${canon} is already in your skills`);
    }
    const row = { id: id(), user_id: me, ...c.map(body), created_at: now() };
    const cols = Object.keys(row);
    await db.run(`INSERT INTO ${c.table} (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')})`, Object.values(row));
    await logActivity(me, activityType[name], `Added ${c.label(body)}`);
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.status(201).json({ item: camel(row) });
  })
);

r.put(
  '/collections/:name/:itemId',
  ah(async (req, res) => {
    const name = req.params.name as CollKey;
    const c = getColl(name);
    const body = (c.schema as z.ZodTypeAny).parse(req.body);
    const db = await getDb();
    const me = uid(req);
    const vals = c.map(body);
    const cols = Object.keys(vals);
    const out = await db.run(
      `UPDATE ${c.table} SET ${cols.map((k, i) => `${k} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1} AND user_id = $${cols.length + 2}`,
      [...Object.values(vals), req.params.itemId, me]
    );
    if (!out.changes) throw new HttpError(404, 'Item not found');
    // An edited project needs a fresh GitHub check.
    if (name === 'projects') await db.run(`UPDATE projects SET link_check = NULL WHERE id = $1 AND user_id = $2`, [req.params.itemId, me]);
    await logActivity(me, 'profile_updated', `Updated ${c.label(body)}`);
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    const row = await db.get(`SELECT * FROM ${c.table} WHERE id = $1`, [req.params.itemId]);
    res.json({ item: camel(row) });
  })
);

r.delete(
  '/collections/:name/:itemId',
  ah(async (req, res) => {
    const c = getColl(req.params.name);
    const db = await getDb();
    const out = await db.run(`DELETE FROM ${c.table} WHERE id = $1 AND user_id = $2`, [req.params.itemId, uid(req)]);
    if (!out.changes) throw new HttpError(404, 'Item not found');
    await pushToRecruiters('candidates_changed', { reason: 'profile' });
    res.json({ ok: true });
  })
);

r.get(
  '/interviews',
  ah(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT i.*, s.requirements_snapshot, rp.company FROM interviews i JOIN match_results mr ON mr.id = i.match_result_id JOIN shortlists s ON s.id = mr.shortlist_id
         LEFT JOIN recruiter_profiles rp ON rp.user_id = i.recruiter_id WHERE i.candidate_id = $1 ORDER BY i.scheduled_date DESC`,
      [uid(req)]
    );
    res.json({ interviews: rows.map((i) => ({ ...mapInterview(i), jobTitle: fromJson<any>(i.requirements_snapshot, {}).jobTitle, company: i.company })) });
  })
);

export default r;
