/**
 * Phone push notifications through Firebase Cloud Messaging (FCM HTTP v1).
 *
 * Off until the server has a Firebase service account:
 *   FIREBASE_SERVICE_ACCOUNT       = the service-account JSON (one line) or the same JSON base64-encoded
 *   or FIREBASE_SERVICE_ACCOUNT_FILE = path to the downloaded JSON file
 * No extra npm package: the OAuth token is signed with Node's crypto (RS256) and sent with fetch.
 * Every notification the server creates (notify()) is also pushed to the user's registered phones.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { getDb, now } from '../db/index.js';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let account: ServiceAccount | null | undefined;
function loadAccount(): ServiceAccount | null {
  if (account !== undefined) return account;
  account = null;
  try {
    let raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim() || '';
    if (!raw && process.env.FIREBASE_SERVICE_ACCOUNT_FILE) raw = readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, 'utf8');
    if (raw && !raw.startsWith('{')) raw = Buffer.from(raw, 'base64').toString('utf8');
    if (raw) {
      const j = JSON.parse(raw);
      if (j.project_id && j.client_email && j.private_key) account = { project_id: j.project_id, client_email: j.client_email, private_key: String(j.private_key).replace(/\\n/g, '\n') };
      else console.warn('[push] FIREBASE_SERVICE_ACCOUNT is missing project_id / client_email / private_key');
    }
  } catch (e) {
    console.warn('[push] Could not read the Firebase service account:', (e as Error).message);
  }
  return account;
}

export const pushConfigured = () => !!loadAccount();

let token: { value: string; exp: number } | null = null;
const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

async function accessToken(sa: ServiceAccount): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const iat = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claims}`);
  const jwt = `${head}.${claims}.${b64url(signer.sign(sa.private_key))}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const j = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !j.access_token) throw new Error(j.error_description || `Google token request failed (${res.status})`);
  token = { value: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return token.value;
}

/** Send a push to every phone the user registered. Never throws (fire-and-forget). */
export async function sendPush(userId: string, title: string, body: string, data: Record<string, unknown> = {}) {
  const sa = loadAccount();
  if (!sa) return;
  try {
    const db = await getDb();
    const rows = await db.all<{ token: string }>(`SELECT token FROM device_tokens WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 10`, [userId]);
    if (!rows.length) return;
    const bearer = await accessToken(sa);
    const strData: Record<string, string> = {};
    for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) strData[k] = typeof v === 'string' ? v : JSON.stringify(v);
    await Promise.all(
      rows.map(async ({ token: t }) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: t,
              notification: { title: title.slice(0, 120), body: body.slice(0, 400) },
              data: strData,
              android: { priority: 'HIGH', notification: { channel_id: 'hiremind', icon: 'ic_stat_hiremind', color: '#1767F0', sound: 'default', ...(strData.conversationId ? { tag: `c-${strData.conversationId}` } : {}) } },
              apns: { payload: { aps: { sound: 'default', badge: 1 } } },
            },
          }),
        }).catch(() => null);
        if (!res) return;
        if (res.status === 404 || res.status === 400) {
          // Uninstalled app / expired token: forget it.
          const txt = await res.text().catch(() => '');
          if (/UNREGISTERED|NOT_FOUND|INVALID_ARGUMENT/.test(txt)) await db.run(`DELETE FROM device_tokens WHERE token = $1`, [t]).catch(() => undefined);
        }
      })
    );
  } catch (e) {
    console.warn('[push] send failed:', (e as Error).message);
  }
}

export async function saveDeviceToken(userId: string, deviceToken: string, platform: string) {
  const db = await getDb();
  const ts = now();
  await db.run(
    `INSERT INTO device_tokens (token, user_id, platform, created_at, updated_at) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, platform = excluded.platform, updated_at = excluded.updated_at`,
    [deviceToken, userId, platform, ts, ts]
  );
  // Keep at most 10 phones per account.
  const extra = await db.all<{ token: string }>(`SELECT token FROM device_tokens WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 100 OFFSET 10`, [userId]);
  for (const r of extra) await db.run(`DELETE FROM device_tokens WHERE token = $1`, [r.token]);
}

export async function removeDeviceToken(userId: string, deviceToken: string) {
  const db = await getDb();
  await db.run(`DELETE FROM device_tokens WHERE token = $1 AND user_id = $2`, [deviceToken, userId]);
}
