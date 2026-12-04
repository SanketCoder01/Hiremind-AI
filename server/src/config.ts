import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');

// Minimal .env loader so the engine/tests work even before `npm install`.
function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnv();

const env = process.env;

export const config = {
  port: Number(env.PORT || 4000),
  clientUrl: env.CLIENT_URL || 'http://localhost:5173',
  /** Extra allowed browser origins, comma separated (e.g. a second domain). */
  extraOrigins: (env.CORS_ORIGINS || '').split(',').map((x) => x.trim().replace(/\/+$/, '')).filter(Boolean),
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  supabase: {
    url: (env.SUPABASE_URL || '').replace(/\/$/, ''),
    secretKey: env.SUPABASE_SECRET_KEY || '',
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY || '',
  },
  db: {
    // Supabase Postgres is the database. DB_CLIENT=sqlite exists only for the automated test harness.
    client: (env.DB_CLIENT === 'sqlite' ? 'sqlite' : 'postgres') as 'sqlite' | 'postgres',
    sqlitePath: path.resolve(ROOT, env.SQLITE_PATH || './data/hiremind.db'),
    url: env.DATABASE_URL || '',
    ssl: env.DATABASE_SSL ? env.DATABASE_SSL === 'true' : /supabase\.(co|com)/.test(env.DATABASE_URL || ''),
  },
  llm: {
    provider: (env.LLM_PROVIDER || '').toLowerCase() as '' | 'anthropic' | 'openai' | 'ollama',
    anthropicKey: env.ANTHROPIC_API_KEY || '',
    anthropicModel: env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
    openaiKey: env.OPENAI_API_KEY || '',
    openaiModel: env.OPENAI_MODEL || 'gpt-4o-mini',
    openaiBaseUrl: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    ollamaModel: env.OLLAMA_MODEL || 'llama3.1',
  },
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'Hiremind <no-reply@hiremind.local>',
  },
  uploadDir: path.resolve(ROOT, 'uploads'),
  // Passcode for the private admin panel (/admin-hiremind). Leave empty to turn the panel off.
  adminKey: env.ADMIN_KEY || '',
};

export const supabaseEnabled = () => !!(config.supabase.url && config.supabase.secretKey);

/** Fail fast with a clear message when Supabase is not fully configured. */
export function assertConfigured() {
  const missing: string[] = [];
  if (!config.supabase.url) missing.push('SUPABASE_URL');
  if (!config.supabase.publishableKey) missing.push('SUPABASE_PUBLISHABLE_KEY');
  if (!config.supabase.secretKey) missing.push('SUPABASE_SECRET_KEY');
  if (config.db.client === 'postgres') {
    if (!config.db.url) missing.push('DATABASE_URL');
    else if (/\[YOUR-PASSWORD\]/i.test(config.db.url)) throw new Error('DATABASE_URL still contains [YOUR-PASSWORD]. Replace it with your Supabase database password in server/.env.');
  }
  if (missing.length) throw new Error(`Missing required settings in server/.env: ${missing.join(', ')}`);
}

if (config.jwtSecret === 'dev-only-secret-change-me' && env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET must be set in production');
}
