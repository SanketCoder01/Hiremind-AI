import { createApp } from './app.js';
import { assertConfigured, config } from './config.js';
import { migrate } from './db/migrate.js';
import { ensureStorage } from './lib/files.js';
import { llmInfo } from './ai/llm.js';
import { status } from './status.js';

/**
 * Start listening immediately, then connect to Supabase. If startup fails (wrong DB password,
 * network blocked, bad key...) the API stays up and returns the exact reason to the browser
 * instead of disappearing, and keeps retrying every 15 seconds.
 */
async function init() {
  try {
    assertConfigured();
    await migrate();
    try {
      const storage = await ensureStorage();
      status.storage = storage;
      status.storageError = null;
    } catch (e: any) {
      status.storageError = String(e?.message || e);
      console.warn(`⚠ Supabase Storage: ${status.storageError} (file uploads will fail until this is fixed)`);
    }
    status.ready = true;
    status.error = null;
    const llm = llmInfo();
    console.log(`✔ Connected to Supabase Postgres — ready`);
    console.log(`   Auth: Supabase Auth (${config.supabase.url})`);
    console.log(`   Storage: ${status.storageError ? 'NOT available — ' + status.storageError : 'Supabase Storage (avatars, resumes, jd-files)'}`);
    console.log(`   Realtime: Supabase Realtime (postgres_changes + broadcast)`);
    console.log(`   AI engine: ${llm.available ? `LLM — ${llm.provider}:${llm.model}` : 'rule-based engine (set LLM_PROVIDER in .env to use an LLM)'}\n`);
  } catch (e: any) {
    status.ready = false;
    status.error = explain(e);
    console.error(`\n✘ Startup failed: ${status.error}\n  Retrying in 15 seconds…\n`);
    setTimeout(init, 15_000);
  }
}

/** Turn low-level connection errors into instructions. */
function explain(e: any): string {
  const m = String(e?.message || e);
  if (/password authentication failed|SASL|authentication failed/i.test(m)) return 'Database password is wrong. Reset it in Supabase → Project Settings → Database and update DATABASE_URL in server/.env.';
  if (/Tenant or user not found/i.test(m)) return 'Supabase pooler rejected the user name. Copy the Session pooler URI again from Supabase → Connect (user must be postgres.<project-ref>).';
  if (/ENOTFOUND|getaddrinfo/i.test(m)) return `Cannot resolve the database host (${m}). Check DATABASE_URL and your internet connection.`;
  if (/ECONNREFUSED|ETIMEDOUT|timeout|ENETUNREACH|EHOSTUNREACH/i.test(m)) return `Cannot reach the Supabase database (${m}). Your network may block port 5432 — try the Transaction pooler URI on port 6543, or another network.`;
  if (/URI malformed|Invalid URL/i.test(m)) return 'DATABASE_URL is not a valid URL. URL-encode special characters in the password (e.g. @ → %40, # → %23, % → %25).';
  if (/self.signed|certificate/i.test(m)) return `SSL problem connecting to the database (${m}). Set DATABASE_SSL=true in server/.env.`;
  return m;
}

const app = createApp();
app.listen(config.port, () => {
  console.log(`\n🚀 Hiremind API listening on http://localhost:${config.port} — connecting to Supabase…`);
  init();
});
