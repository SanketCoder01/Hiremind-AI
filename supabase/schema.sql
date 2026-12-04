-- Hiremind schema for Supabase. All tables live in their own "hiremind" schema, so existing
-- tables in "public" are never touched. The API server applies this automatically on startup;
-- running it in the SQL editor is optional.

-- Earlier builds used a "talentlens" schema: rename it so existing data is kept.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'talentlens') AND NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'hiremind') THEN
    ALTER SCHEMA talentlens RENAME TO hiremind;
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS hiremind;

-- users.id is the Supabase Auth user id (auth.users.id). Passwords live only in Supabase Auth.
CREATE TABLE IF NOT EXISTS hiremind.users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('candidate','recruiter')),
  full_name TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_users_role ON hiremind.users(role);

CREATE TABLE IF NOT EXISTS hiremind.candidate_profiles (
  user_id TEXT PRIMARY KEY REFERENCES hiremind.users(id) ON DELETE CASCADE,
  phone TEXT,
  gender TEXT,
  date_of_birth TEXT,
  city TEXT,
  state TEXT,
  country TEXT DEFAULT 'India',
  preferred_location TEXT,
  summary TEXT,
  employment_status TEXT,
  headline TEXT,
  avatar_path TEXT,
  github_url TEXT,
  linkedin_url TEXT,
  portfolio_url TEXT,
  other_links TEXT,
  resume_path TEXT,
  resume_name TEXT,
  resume_text TEXT,
  visibility TEXT NOT NULL DEFAULT 'visible',
  notify_on_discovery INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_cp_state ON hiremind.candidate_profiles(state);

CREATE INDEX IF NOT EXISTS idx_cp_city ON hiremind.candidate_profiles(city);

CREATE INDEX IF NOT EXISTS idx_cp_visibility ON hiremind.candidate_profiles(visibility);

CREATE TABLE IF NOT EXISTS hiremind.recruiter_profiles (
  user_id TEXT PRIMARY KEY REFERENCES hiremind.users(id) ON DELETE CASCADE,
  company TEXT,
  designation TEXT,
  phone TEXT,
  city TEXT,
  state TEXT,
  website TEXT,
  linkedin_url TEXT,
  industry TEXT,
  about TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS hiremind.education (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  degree TEXT NOT NULL,
  specialization TEXT,
  institution TEXT NOT NULL,
  university TEXT,
  start_year INTEGER,
  graduation_year INTEGER,
  score TEXT,
  coursework TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_edu_user ON hiremind.education(user_id);

CREATE TABLE IF NOT EXISTS hiremind.skills (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  proficiency TEXT NOT NULL DEFAULT 'intermediate',
  years DOUBLE PRECISION DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skills_user ON hiremind.skills(user_id);

CREATE INDEX IF NOT EXISTS idx_skills_name ON hiremind.skills(name);

CREATE TABLE IF NOT EXISTS hiremind.projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  technologies TEXT,
  skills_demonstrated TEXT,
  start_date TEXT,
  end_date TEXT,
  github_url TEXT,
  live_url TEXT,
  demo_url TEXT,
  images TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_user ON hiremind.projects(user_id);

CREATE TABLE IF NOT EXISTS hiremind.internships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  organization TEXT NOT NULL,
  role TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'internship',
  start_date TEXT,
  end_date TEXT,
  responsibilities TEXT,
  technologies TEXT,
  achievements TEXT,
  links TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_intern_user ON hiremind.internships(user_id);

CREATE TABLE IF NOT EXISTS hiremind.certifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  issuer TEXT NOT NULL,
  issue_date TEXT,
  credential_id TEXT,
  verification_url TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cert_user ON hiremind.certifications(user_id);

CREATE TABLE IF NOT EXISTS hiremind.candidate_preferences (
  user_id TEXT PRIMARY KEY REFERENCES hiremind.users(id) ON DELETE CASCADE,
  preferred_states TEXT,
  preferred_cities TEXT,
  work_modes TEXT,
  job_types TEXT,
  open_to_relocate INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS hiremind.jds (
  id TEXT PRIMARY KEY,
  recruiter_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  file_name TEXT,
  file_path TEXT,
  mime TEXT,
  raw_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploaded',
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_jds_recruiter ON hiremind.jds(recruiter_id);

CREATE TABLE IF NOT EXISTS hiremind.jd_analyses (
  jd_id TEXT PRIMARY KEY REFERENCES hiremind.jds(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  engine TEXT NOT NULL,
  model TEXT,
  warnings TEXT,
  edited INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS hiremind.shortlists (
  id TEXT PRIMARY KEY,
  jd_id TEXT NOT NULL REFERENCES hiremind.jds(id) ON DELETE CASCADE,
  recruiter_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  engine TEXT NOT NULL,
  total_screened INTEGER NOT NULL DEFAULT 0,
  eligible_count INTEGER NOT NULL DEFAULT 0,
  requirements_snapshot TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shortlists_recruiter ON hiremind.shortlists(recruiter_id);

CREATE INDEX IF NOT EXISTS idx_shortlists_jd ON hiremind.shortlists(jd_id);

CREATE TABLE IF NOT EXISTS hiremind.match_results (
  id TEXT PRIMARY KEY,
  shortlist_id TEXT NOT NULL REFERENCES hiremind.shortlists(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  rank INTEGER,
  score DOUBLE PRECISION NOT NULL,
  eligible INTEGER NOT NULL,
  breakdown TEXT,
  requirement_results TEXT,
  hidden_skills TEXT,
  explanation TEXT,
  status TEXT NOT NULL DEFAULT 'matched',
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_mr_shortlist ON hiremind.match_results(shortlist_id);

CREATE INDEX IF NOT EXISTS idx_mr_candidate ON hiremind.match_results(candidate_id);

CREATE INDEX IF NOT EXISTS idx_mr_status ON hiremind.match_results(status);

CREATE TABLE IF NOT EXISTS hiremind.evidence_records (
  id TEXT PRIMARY KEY,
  match_result_id TEXT NOT NULL REFERENCES hiremind.match_results(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL,
  requirement TEXT NOT NULL,
  skill TEXT,
  source_type TEXT NOT NULL,
  source_id TEXT,
  source_title TEXT,
  excerpt TEXT,
  evidence_type TEXT NOT NULL,
  strength DOUBLE PRECISION NOT NULL,
  inferred INTEGER NOT NULL DEFAULT 0,
  link_url TEXT,
  link_status TEXT
);

CREATE INDEX IF NOT EXISTS idx_ev_match ON hiremind.evidence_records(match_result_id);

CREATE TABLE IF NOT EXISTS hiremind.status_history (
  id TEXT PRIMARY KEY,
  match_result_id TEXT NOT NULL REFERENCES hiremind.match_results(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL,
  recruiter_id TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sh_match ON hiremind.status_history(match_result_id);

CREATE TABLE IF NOT EXISTS hiremind.interviews (
  id TEXT PRIMARY KEY,
  match_result_id TEXT NOT NULL REFERENCES hiremind.match_results(id) ON DELETE CASCADE,
  recruiter_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  scheduled_date TEXT,
  scheduled_time TEXT,
  duration_min INTEGER DEFAULT 45,
  mode TEXT NOT NULL DEFAULT 'video',
  meeting_link TEXT,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'invited',
  feedback TEXT,
  rating INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_int_recruiter ON hiremind.interviews(recruiter_id);

CREATE INDEX IF NOT EXISTS idx_int_candidate ON hiremind.interviews(candidate_id);

CREATE TABLE IF NOT EXISTS hiremind.notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON hiremind.notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS hiremind.activities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  meta TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_act_user ON hiremind.activities(user_id, created_at);

CREATE TABLE IF NOT EXISTS hiremind.recruiter_notes (
  id TEXT PRIMARY KEY,
  recruiter_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_pair ON hiremind.recruiter_notes(recruiter_id, candidate_id);

CREATE TABLE IF NOT EXISTS hiremind.conversations (
  id TEXT PRIMARY KEY,
  recruiter_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  candidate_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  subject TEXT,
  created_at TEXT NOT NULL,
  last_message_at TEXT NOT NULL,
  UNIQUE (recruiter_id, candidate_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_recruiter ON hiremind.conversations(recruiter_id, last_message_at);

CREATE INDEX IF NOT EXISTS idx_conv_candidate ON hiremind.conversations(candidate_id, last_message_at);

CREATE TABLE IF NOT EXISTS hiremind.messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES hiremind.conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_msg_conv ON hiremind.messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS hiremind.email_outbox (
  id TEXT PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  provider TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hiremind.contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Columns added after the first release (no-ops on a fresh database).

ALTER TABLE hiremind.recruiter_profiles ADD COLUMN IF NOT EXISTS linkedin_url TEXT;

ALTER TABLE hiremind.recruiter_profiles ADD COLUMN IF NOT EXISTS industry TEXT;

ALTER TABLE hiremind.recruiter_profiles ADD COLUMN IF NOT EXISTS about TEXT;

-- Only the server (direct connection) can read/write; RLS blocks the REST API.

ALTER TABLE hiremind.users ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.candidate_profiles ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.recruiter_profiles ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.education ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.skills ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.projects ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.internships ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.certifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.candidate_preferences ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.jds ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.jd_analyses ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.shortlists ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.match_results ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.evidence_records ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.status_history ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.interviews ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.activities ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.recruiter_notes ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.conversations ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.email_outbox ENABLE ROW LEVEL SECURITY;

ALTER TABLE hiremind.contact_messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS hiremind.device_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hiremind.users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON hiremind.device_tokens(user_id);
ALTER TABLE hiremind.device_tokens ENABLE ROW LEVEL SECURITY;

-- Realtime: signed-in users may receive only their own notifications / conversations / messages.

GRANT USAGE ON SCHEMA hiremind TO authenticated;

GRANT SELECT ON hiremind.notifications, hiremind.conversations, hiremind.messages TO authenticated;

DROP POLICY IF EXISTS tl_notifications_own ON hiremind.notifications;

CREATE POLICY tl_notifications_own ON hiremind.notifications FOR SELECT TO authenticated USING (user_id = (select auth.uid())::text);

DROP POLICY IF EXISTS tl_conversations_participant ON hiremind.conversations;

CREATE POLICY tl_conversations_participant ON hiremind.conversations FOR SELECT TO authenticated USING (recruiter_id = (select auth.uid())::text OR candidate_id = (select auth.uid())::text);

DROP POLICY IF EXISTS tl_messages_participant ON hiremind.messages;

CREATE POLICY tl_messages_participant ON hiremind.messages FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM hiremind.conversations c WHERE c.id = messages.conversation_id AND (c.recruiter_id = (select auth.uid())::text OR c.candidate_id = (select auth.uid())::text)));

DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['notifications','conversations','messages'] LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'hiremind' AND tablename = t) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE hiremind.%I', t);
      END IF;
    END LOOP;
  END IF;
END $$;

-- ---------- Added features ----------
-- Placement: candidates choose whether they are still open to offers after being selected.
ALTER TABLE hiremind.candidate_profiles ADD COLUMN IF NOT EXISTS open_to_offers INTEGER NOT NULL DEFAULT 1;
-- GitHub evidence check results.
ALTER TABLE hiremind.candidate_profiles ADD COLUMN IF NOT EXISTS github_check TEXT;
ALTER TABLE hiremind.projects ADD COLUMN IF NOT EXISTS link_check TEXT;
-- Extra indexes for large numbers of users.
CREATE INDEX IF NOT EXISTS idx_users_created ON hiremind.users(created_at);
CREATE INDEX IF NOT EXISTS idx_mr_shortlist_rank ON hiremind.match_results(shortlist_id, rank);
CREATE INDEX IF NOT EXISTS idx_mr_candidate_status ON hiremind.match_results(candidate_id, status);
CREATE INDEX IF NOT EXISTS idx_notif_user_created ON hiremind.notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_jds_recruiter_created ON hiremind.jds(recruiter_id, created_at);
CREATE INDEX IF NOT EXISTS idx_int_recruiter_status ON hiremind.interviews(recruiter_id, status);
CREATE INDEX IF NOT EXISTS idx_ev_candidate ON hiremind.evidence_records(candidate_id);
