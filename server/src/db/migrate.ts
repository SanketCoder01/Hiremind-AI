import { getDb, PG_SCHEMA } from './index.js';
import { COLUMN_UPGRADES, SCHEMA, SUPABASE_REALTIME_SQL, TABLES } from './schema.js';
import { pathToFileURL } from 'node:url';

export async function migrate() {
  const db = await getDb();
  if (db.client === 'postgres') {
    // The project was renamed from TalentLens to Hiremind: keep existing data by renaming the old schema.
    const old = await db.get(`SELECT 1 AS ok FROM pg_namespace WHERE nspname = 'talentlens'`);
    const cur = await db.get(`SELECT 1 AS ok FROM pg_namespace WHERE nspname = $1`, [PG_SCHEMA]);
    if (old && !cur && PG_SCHEMA !== 'talentlens') await db.exec(`ALTER SCHEMA talentlens RENAME TO ${PG_SCHEMA}`);
    await db.exec(`CREATE SCHEMA IF NOT EXISTS ${PG_SCHEMA}`);
  }
  // Split on statement boundaries so it works with drivers that reject multi-statement strings.
  for (const stmt of SCHEMA.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    await db.exec(stmt);
  }
  for (const c of COLUMN_UPGRADES) {
    if (db.client === 'postgres') await db.exec(`ALTER TABLE ${c.table} ADD COLUMN IF NOT EXISTS ${c.column} ${c.type}`);
    else {
      const cols = await db.all<{ name: string }>(`PRAGMA table_info(${c.table})`);
      if (!cols.some((x) => x.name === c.column)) await db.exec(`ALTER TABLE ${c.table} ADD COLUMN ${c.column} ${c.type}`);
    }
  }
  if (db.client === 'postgres') {
    // Supabase exposes the public schema through its REST API to anyone holding the publishable key.
    // Enable RLS with NO policies so only the server (direct Postgres connection) can read/write.
    for (const t of TABLES) await db.exec(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
    const isSupabase = await db.get(`SELECT 1 AS ok FROM pg_namespace WHERE nspname = 'auth'`);
    const hasUid = isSupabase && (await db.get(`SELECT 1 AS ok FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'auth' AND p.proname = 'uid'`));
    if (hasUid) {
      // Realtime evaluates RLS as the signed-in user, who needs read access to these three tables.
      await db.exec(`GRANT USAGE ON SCHEMA ${PG_SCHEMA} TO authenticated`);
      await db.exec(`GRANT SELECT ON ${PG_SCHEMA}.notifications, ${PG_SCHEMA}.conversations, ${PG_SCHEMA}.messages TO authenticated`);
      for (const stmt of SUPABASE_REALTIME_SQL) await db.exec(stmt.replace(/__SCHEMA__/g, PG_SCHEMA));
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  migrate()
    .then(() => {
      console.log('✔ Database schema is up to date');
      process.exit(0);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
