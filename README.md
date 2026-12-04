# Hiremind — evidence-grounded AI recruitment

Recruiters upload an existing job description. Hiremind extracts structured requirements and checks every candidate's projects, internships, certifications and resume for **evidence**. It then returns up to 20 candidates who meet **every** mandatory requirement, and explains each match.

- **Candidate portal:** profile, education, skills, projects, internships, certifications, links and resume, preferences, notifications, real-time messages, privacy controls.
- **Recruiter portal:** overview charts, JD upload (PDF/DOCX/TXT or pasted text), AI JD analysis with editable requirements, evidence-based top-20 matching, hidden-skill detection, natural-language assistant, side-by-side comparison, candidate database with regional discovery, interview management, notes, real-time messages, activity history.
- **Backend:** Express + TypeScript on Supabase: Auth (login), Postgres (all data), Storage (files) and Realtime (live updates and messages).

## 1. Requirements

- **Node.js 22.13 or newer** (Node 24 recommended). Check with `node -v`.
- Your Supabase project (URL and keys are already in `server/.env`).

## 2. Supabase setup (one-time)

**a) Database password.** `server/.env` already contains your Session pooler connection string:

```
DATABASE_URL=postgresql://postgres.anwhixizesauhtlpixgs:[YOUR-PASSWORD]@aws-1-ap-south-1.pooler.supabase.com:5432/postgres
```

Replace `[YOUR-PASSWORD]` with your database password (Dashboard → Project Settings → Database → reset it there if you don't know it). If the password contains special characters such as `@ # / ?`, URL-encode them (for example `@` → `%40`). The server refuses to start while the placeholder is still there.

**b) Auth URLs.** Go to Dashboard → Authentication → URL Configuration:
- Site URL: `http://localhost:5173`
- Redirect URLs: add `http://localhost:5173/**`

Confirmation and password-reset emails link back to these pages.

**c) Email confirmation.** "Confirm email" is on by default, so users must click the link Supabase emails them before they can log in. Supabase's built-in email sender only allows a few emails per hour. For real use, add your own SMTP under Authentication → Emails → SMTP Settings. For quick local testing you can turn off "Confirm email" (Authentication → Sign In / Providers → Email).

**d) Nothing else to create by hand.** On first start the server:
- creates every table inside its own **`hiremind` schema**, so existing tables in `public` (for example from an older project) are never touched or clashed with;
- enables Row Level Security on every table, so the publishable key can't read data through the REST API;
- adds read-only Realtime policies so each signed-in user can only receive their own notifications, conversations and messages;
- adds those tables to the `supabase_realtime` publication;
- creates the Storage buckets `avatars` (public), `resumes` (private) and `jd-files` (private).

(`supabase/schema.sql` contains the same SQL if you prefer to run it in the SQL editor; it is safe to run more than once. You can browse the data in Table Editor by switching the schema dropdown to `hiremind`.)

**Security:** `SUPABASE_SECRET_KEY` is used only by the server and is never sent to the browser. Because the key was shared in a chat, rotate it in Project Settings → API Keys and update `server/.env`.

## 3. Install and run

From this folder (`Final Year Project`):

```bash
npm install       # installs root, server and client dependencies (one command)
npm run dev       # starts API (http://localhost:4000) and web app (http://localhost:5173)
```

Open http://localhost:5173 and create real accounts. Nothing is pre-filled: every candidate, recruiter, JD, shortlist, message and notification comes from real use and is stored in Supabase. To watch realtime in action, use one normal window as a recruiter and a private window as a candidate.

| Command | What it does |
|---|---|
| `npm test` | Runs the matching-engine unit tests |
| `npm run build` | Builds the client into `client/dist`, which the server then serves |
| `npm start` | Runs the API in production mode |

## 4. AI / LLM

Matching is always deterministic and traceable. An LLM is optional and is used for JD extraction, assistant query interpretation and comparison explanations. Set one of these in `server/.env`:

```
LLM_PROVIDER=anthropic   ANTHROPIC_API_KEY=...   ANTHROPIC_MODEL=claude-sonnet-4-5
LLM_PROVIDER=openai      OPENAI_API_KEY=...      OPENAI_MODEL=gpt-4o-mini
LLM_PROVIDER=ollama      OPENAI_BASE_URL=http://localhost:11434/v1   OLLAMA_MODEL=llama3.1
```

Without a provider, a rule-based engine runs, and the UI labels it **"Rule-based engine — no LLM configured"**. The app never claims an LLM ran when it didn't.

## 5. Login and email

Sign-up, login, email confirmation, password reset and password change all go through **Supabase Auth** (`supabase-js` in the browser). The API checks every request's Supabase access token with the secret key. On a user's first request it creates their Hiremind profile, using the same id as `auth.users`. The role (candidate or recruiter) is chosen at sign-up and can't be changed afterwards. Deleting an account also deletes the Supabase Auth user.

Recruitment notification emails (shortlisted, interview, selected...) are always shown in the app in real time. If `SMTP_*` is set in `server/.env`, they are also emailed. Otherwise they are recorded in the `email_outbox` table.

## 6. How matching works

1. Text is extracted from the JD (pdf-parse / mammoth).
2. Requirements are structured as **mandatory / preferred / optional** (skills, education, experience, location, certifications) and reviewed by the recruiter.
3. Skill names are normalised (aliases plus implications such as TypeScript ⇒ JavaScript and PostgreSQL ⇒ SQL).
4. Every visible candidate is evaluated requirement by requirement:
   - **Demonstrated**: found in a project, internship or certification, with the exact sentence and source stored in `evidence_records`.
   - **Claimed**: only in the skills list or resume.
   - **Related only**: e.g. Next.js for a React requirement. This never satisfies a requirement.
   - External links are recorded as **not verified**.
5. **Mandatory gate:** a candidate missing any mandatory requirement is never ranked, so similarity can't compensate.
6. The score is 55% mandatory strength, 20% preferred, 5% optional, 10% evidence depth and 10% profile–JD similarity (re-weighted when a group is empty). The breakdown is shown in the UI.
7. Up to 20 eligible candidates are returned, and fewer if fewer qualify. The closest ineligible candidates are listed separately with their missing requirements.
8. **Hidden skills:** skills demonstrated in projects or internships but not listed by the candidate. They are labelled *AI-inferred · not confirmed by candidate* and given a confidence level.
9. Gender, date of birth and contact details are not part of the matching input and are never shown to recruiters.

## 7. Realtime (Supabase Realtime)

- **Messages, read receipts, notifications:** the browser subscribes to `postgres_changes` on `messages`, `conversations` and `notifications`. RLS policies mean each user only receives rows they're part of.
- **Candidate updates → recruiters:** when a candidate registers or edits their profile, skills, projects, resume and so on, the server sends a broadcast on a private recruiters channel. Open recruiter dashboards, searches and profiles refresh immediately.
- **Status changes → candidates:** shortlisted, interview scheduled, selected or rejected each create a notification row, which reaches the candidate instantly and updates their overview.

The header badge shows **Live** while connected. If the connection drops, pages fall back to refreshing every 20 seconds. If you turn on "Private channels only" in Realtime settings, the broadcast channels will need Realtime authorization policies.

## 8. Project structure

```
client/   React 19 + TypeScript + Vite + Tailwind v4 + Framer Motion + Recharts + Lucide
  src/components/fx        animation primitives (split/blur text, count-up, spotlight & 3D tilt cards, magnetic CTA, dot field…)
  src/pages/public|auth|candidate|recruiter
server/   Express + TypeScript (tsx)
  src/ai                   taxonomy, JD extraction (LLM + rules), evidence, matching engine, assistant, comparison
  src/routes               auth, candidate, recruiter, messages, notifications, public
  src/db                   schema + migrations (Supabase Postgres, RLS, Realtime publication)
  tests/                   engine unit tests
supabase/schema.sql        same schema for the SQL editor
```

## 9. Notes

- The ReactBits and MotionSites skills were not available when this was built. Equivalent components are in `client/src/components/fx` and can be swapped for the official ones.
- `npm run typecheck --prefix client` / `--prefix server` runs the TypeScript checker. `npm run build` uses Vite only, so a type warning won't block a build.

## 10. New features (December 2026)

| Feature | Where | How it works |
|---|---|---|
| **Separate candidate & recruiter logins** | Whole app | Each role keeps its own saved session (`hiremind-auth-candidate` / `hiremind-auth-recruiter`). `/candidate/*` pages always use the candidate session and `/recruiter/*` pages the recruiter session, so logging in as one never logs the other out. Test it with one tab per role. |
| **Placed status + "open to more offers"** | Candidate dashboard, recruiter candidate cards / profile / shortlist | When any company marks a candidate *Selected*, other recruiters see **"Placed at <company>"**. The candidate gets a banner with an **Open to more offers** switch. Recruiters can still shortlist or select a placed candidate; they are asked to confirm first. |
| **Dashboard charts** | Candidate & recruiter overview | Donut and bar charts (profile mix, skills by category, recruitment progress, candidates by region, placement status). Colours were checked for colour-blind readability. |
| **Admin panel (private link)** | `http://localhost:5173/admin-hiremind` | Not linked anywhere. Set `ADMIN_KEY=<passcode of 10+ characters>` in `server/.env` and restart. Shows companies, students, placed / not placed, placement rate, sign-ups per day, students by state/region, hires by company, latest sign-ups and placements. Refreshes every 5 seconds. Read-only. |
| **GitHub evidence check** | Recruiter: candidate profile → *Verify GitHub links*. Candidate: Projects → *Check my GitHub links* | Uses the public GitHub API to check that each repository exists and that its languages match the claimed technologies: *GitHub verified*, *Language mismatch*, *Not found*. Optional: `GITHUB_TOKEN=` in `server/.env` raises GitHub's limit from 60 to 5,000 checks per hour. The matching score is unchanged; this is an extra trust signal. |
| **Resume auto-fill** | Candidate → Portfolio & links → *Auto-fill profile from resume* (also offered right after uploading) | Rule-based parser (no LLM) reads the resume text and suggests skills, education, projects, internships, certifications, links and summary. The candidate unticks anything wrong and saves. Items missing required details are skipped and listed. |
| **Shortlist report (PDF)** | Shortlist page → *Report (PDF)* | Clean A4 report: summary numbers, requirements, ranked table, and per-candidate evidence. *Download PDF* uses the browser's Save as PDF. |

New database columns (`candidate_profiles.open_to_offers`, `candidate_profiles.github_check`, `projects.link_check`) are added automatically when the server starts. `supabase/schema.sql` has the same `ALTER TABLE` lines.

## 11. Built for many users (scale & security)

**Scale**
- **Shared candidate cache:** recruiter dashboards, search, matching and the assistant share one in-memory copy of the candidate pool (refreshed after every candidate change, or every 60 s). 1,000 simultaneous requests cost one database load.
- **Paginated search:** the candidate database returns 50 cards per page; the expensive per-card work is only done for that page.
- **Matching in worker threads:** JD matching runs in background threads (`MATCH_CONCURRENCY`, default 2), so the API stays responsive while a large pool is scored (20,000 candidates ≈ 1–2 s).
- **Realtime that scales:** broadcast-only (no per-row database subscriptions). "Candidates changed" signals are throttled to one per 10 s and each recruiter's browser refetches after a random 0–4 s delay, avoiding refetch storms.
- **Database:** chunked ID queries (no bind-parameter limit), extra indexes, configurable pool (`DB_POOL_MAX`) and a 20 s statement timeout. With several server instances, use Supabase's pooler connection string (port 6543).
- **Cached sign-in checks:** verified sessions and user rows are cached for 60 s (bounded, hashed keys).

**Security**
- Per-user rate limits (not per IP, so a shared college Wi-Fi is fine), plus tighter limits on matching, assistant, uploads, link checks, messages and the contact form.
- Content-Security-Policy and other security headers (Helmet); set `TRUST_PROXY=1` behind a proxy/load balancer.
- Uploads are checked by their real content (magic bytes), not only the file extension.
- Link checks cannot reach local or private network addresses (SSRF protection); redirects are re-checked.
- Admin panel: passcode of at least 10 characters, timing-safe comparison, rate limited, read-only.
- Unchanged and still in place: Supabase-verified tokens, fixed roles, ownership checks on every match/interview/conversation, hidden profiles, row-level security, random file names.

Tested: 14 automated tests (`npm test` in `server/`), and a load test with 5,000 candidates / 200 recruiters.

## 12. Mobile app (Android & iOS)

A separate phone app lives in **`mobile/`** — its own mobile design (tab bar, swipe-back, bottom sheets,
pull-to-refresh, animations) for both candidates and recruiters, using the same server and Supabase.
Rename `mobile/env.example.txt` to `mobile/.env` with your live server address, then run `npm run android`
inside `mobile`. Full guide: [MOBILE_APP.md](MOBILE_APP.md).
