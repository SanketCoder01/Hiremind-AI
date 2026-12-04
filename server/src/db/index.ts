/**
 * Portable database layer.
 *
 * All SQL in this project is written once using Postgres-style `$1, $2` placeholders and
 * portable types (TEXT / INTEGER / REAL). It runs on:
 *   - SQLite via Node's built-in `node:sqlite` (default, zero setup), or
 *   - PostgreSQL / Supabase via `pg` when DB_CLIENT=postgres.
 *
 * JSON columns are stored as TEXT and (de)serialised in the repository code.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { TABLES } from './schema.js';

export type Row = Record<string, any>;

export interface Db {
  client: 'sqlite' | 'postgres';
  all<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Row>(sql: string, params?: unknown[]): Promise<T | undefined>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
  exec(sql: string): Promise<void>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const norm = (p: unknown) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : p);
const plain = (r: any) => (r ? { ...r } : r);

async function createSqlite(file: string): Promise<Db> {
  const { DatabaseSync } = await import('node:sqlite');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const conv = (sql: string) => sql.replace(/\$(\d+)/g, '?$1');
  const cache = new Map<string, any>();
  const prep = (sql: string) => {
    let s = cache.get(sql);
    if (!s) {
      s = raw.prepare(conv(sql));
      cache.set(sql, s);
    }
    return s;
  };
  let depth = 0;
  const db: Db = {
    client: 'sqlite',
    async all(sql, params = []) {
      return prep(sql).all(...params.map(norm)).map(plain);
    },
    async get(sql, params = []) {
      return plain(prep(sql).get(...params.map(norm)));
    },
    async run(sql, params = []) {
      const r = prep(sql).run(...params.map(norm));
      return { changes: Number(r.changes) };
    },
    async exec(sql) {
      raw.exec(sql);
    },
    async tx(fn) {
      if (depth > 0) return fn(db);
      depth++;
      raw.exec('BEGIN');
      try {
        const out = await fn(db);
        raw.exec('COMMIT');
        return out;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
    async close() {
      raw.close();
    },
  };
  return db;
}

/**
 * On Postgres every Hiremind table lives in its own schema (default "hiremind"), so it can
 * never collide with tables that already exist in "public". Table names in our SQL are
 * schema-qualified automatically; this works with session AND transaction poolers.
 */
export const PG_SCHEMA = (process.env.DB_SCHEMA || 'hiremind').replace(/[^a-z0-9_]/gi, '');
const tableRe = new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|TABLE|ON|EXISTS|REFERENCES)(\\s+)(${TABLES.join('|')})\\b(?!\\.)`, 'gi');
const qualifyCache = new Map<string, string>();
export function qualify(sql: string): string {
  let out = qualifyCache.get(sql);
  if (out === undefined) {
    out = sql.replace(tableRe, (_m, kw: string, sp: string, t: string) => `${kw}${sp}${PG_SCHEMA}.${t.toLowerCase()}`);
    if (qualifyCache.size < 5000) qualifyCache.set(sql, out);
  }
  return out;
}

async function createPostgres(url: string, ssl: boolean): Promise<Db> {
  const pg = (await import('pg')).default;
  // COUNT() etc. return bigint (int8) as strings by default; parse to number.
  pg.types.setTypeParser(20, (v: string) => Number(v));
  pg.types.setTypeParser(1700, (v: string) => Number(v));
  // Pool size is configurable (DB_POOL_MAX). Use Supabase's connection pooler URL (port 6543)
  // when running several server instances. Slow queries are stopped after 20 s.
  const pool = new pg.Pool({
    connectionString: url,
    ssl: ssl ? { rejectUnauthorized: false } : undefined,
    // Supabase's session pooler (port 5432) allows ~15 connections in total, so stay at 10 by default.
    // For more, use the transaction pooler URL (port 6543) and raise DB_POOL_MAX.
    max: Math.max(2, Number(process.env.DB_POOL_MAX || 10)),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    statement_timeout: Number(process.env.DB_STATEMENT_TIMEOUT_MS || 20_000),
  });
  // An idle client losing its connection must not crash the API.
  pool.on('error', (e: Error) => console.error('[db] idle connection error:', e.message));

  const wrap = (q: { query: (s: string, p?: unknown[]) => Promise<any> }, inTx: boolean): Db => {
    const self: Db = {
      client: 'postgres',
      async all(sql, params = []) {
        return (await q.query(qualify(sql), params.map(norm))).rows;
      },
      async get(sql, params = []) {
        return (await q.query(qualify(sql), params.map(norm))).rows[0];
      },
      async run(sql, params = []) {
        const r = await q.query(qualify(sql), params.map(norm));
        return { changes: r.rowCount ?? 0 };
      },
      async exec(sql) {
        await q.query(qualify(sql));
      },
      async tx(fn) {
        if (inTx) return fn(self);
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const out = await fn(wrap(client, true));
          await client.query('COMMIT');
          return out;
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
      },
      async close() {
        if (!inTx) await pool.end();
      },
    };
    return self;
  };
  return wrap(pool, false);
}

let instance: Db | null = null;

export async function getDb(): Promise<Db> {
  if (instance) return instance;
  if (config.db.client === 'postgres') {
    if (!config.db.url) throw new Error('DB_CLIENT=postgres requires DATABASE_URL');
    instance = await createPostgres(config.db.url, config.db.ssl);
  } else {
    instance = await createSqlite(process.env.SQLITE_MEMORY === '1' ? ':memory:' : config.db.sqlitePath);
  }
  return instance;
}

/** For tests: replace the shared instance. */
export async function useInMemoryDb(): Promise<Db> {
  instance = await createSqlite(':memory:');
  return instance;
}

export const id = () => randomUUID();
export const now = () => new Date().toISOString();
export const toJson = (v: unknown) => JSON.stringify(v ?? null);
export function fromJson<T>(v: unknown, fallback: T): T {
  if (v === null || v === undefined || v === '') return fallback;
  if (typeof v !== 'string') return v as T;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}
