/**
 * "Remember me": the last account's email + password, saved only on this phone.
 *  1. Email + role: always kept (not secret) so the login form and "Continue as" work.
 *  2. Password: in the OS secure store (Android Keystore / iOS Keychain).
 *     If that store fails on a device, the password is encrypted with AES-GCM using a
 *     non-extractable key that lives in the app's private IndexedDB (cannot be read out).
 * In the browser (development) only the email is remembered.
 */
import { isNative } from './env';
import type { Role } from './types';

export interface SavedLogin {
  email: string;
  password: string;
  role: Role;
}
const PLAIN_KEY = 'hiremind-saved-email';
const SECURE_KEY = 'login';
let prefixSet = false;

/** A native call that never answers must not freeze the login screen. */
function withTimeout<T>(p: Promise<T>, ms = 2500): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

/** Saved email + role, read instantly (no native call). */
export function getSavedEmail(): { email: string; role: Role } | null {
  try {
    const raw = localStorage.getItem(PLAIN_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v?.email ? v : null;
  } catch {
    return null;
  }
}

// ---------- 1. OS secure store ----------
async function secure() {
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
  if (!prefixSet) {
    await SecureStorage.setKeyPrefix('hiremind_');
    prefixSet = true;
  }
  return SecureStorage;
}

// ---------- 2. Fallback: AES-GCM with a non-extractable key in IndexedDB ----------
const DB = 'hiremind-vault';
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const q = db.transaction('kv').objectStore('kv').get(key);
    q.onsuccess = () => resolve(q.result as T | undefined);
    q.onerror = () => reject(q.error);
  });
}
async function idbSet(key: string, value: unknown) {
  const db = await idb();
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(value, key);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}
async function idbDel(key: string) {
  const db = await idb();
  return new Promise<void>((resolve) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').delete(key);
    t.oncomplete = () => resolve();
    t.onerror = () => resolve();
  });
}
async function vaultKey(): Promise<CryptoKey> {
  let k = await idbGet<CryptoKey>('key');
  if (!k) {
    k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await idbSet('key', k);
  }
  return k;
}
async function vaultSave(secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await vaultKey(), new TextEncoder().encode(secret));
  await idbSet('login', { iv, data });
}
async function vaultLoad(): Promise<string | null> {
  const v = await idbGet<{ iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }>('login');
  if (!v) return null;
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: v.iv }, await vaultKey(), v.data);
  return new TextDecoder().decode(plain);
}

// ---------- public API ----------
export async function getSavedLogin(): Promise<SavedLogin | null> {
  const plain = getSavedEmail();
  if (!plain) return null;
  if (!isNative) return { ...plain, password: '' };
  let password = '';
  try {
    const raw = await withTimeout((async () => (await secure()).getItem(SECURE_KEY))());
    if (raw) {
      const v = JSON.parse(raw) as SavedLogin;
      if (v.email === plain.email) password = v.password || '';
    }
  } catch (e) {
    console.warn('[remember] secure store read failed', e);
  }
  if (!password) {
    try {
      const raw = await withTimeout(vaultLoad());
      if (raw) {
        const v = JSON.parse(raw) as SavedLogin;
        if (v.email === plain.email) password = v.password || '';
      }
    } catch (e) {
      console.warn('[remember] vault read failed', e);
    }
  }
  return { ...plain, password };
}

/** Returns how much was saved: 'full' (email + password), 'email' (password could not be stored). */
export async function saveLogin(v: SavedLogin): Promise<'full' | 'email' | 'none'> {
  try {
    localStorage.setItem(PLAIN_KEY, JSON.stringify({ email: v.email, role: v.role }));
  } catch {
    return 'none';
  }
  if (!isNative) return 'email';
  const json = JSON.stringify(v);
  try {
    await withTimeout((async () => (await secure()).setItem(SECURE_KEY, json))());
    const check = await withTimeout((async () => (await secure()).getItem(SECURE_KEY))());
    if (check === json) {
      idbDel('login').catch(() => undefined);
      return 'full';
    }
  } catch (e) {
    console.warn('[remember] secure store write failed, using vault', e);
  }
  try {
    await withTimeout(vaultSave(json));
    return 'full';
  } catch (e) {
    console.warn('[remember] vault write failed', e);
    return 'email';
  }
}

/** Keep the saved login in step after a password change. */
export async function updateSavedPassword(password: string) {
  const cur = await getSavedLogin();
  if (cur && isNative) await saveLogin({ ...cur, password });
}

export async function forgetLogin() {
  try {
    localStorage.removeItem(PLAIN_KEY);
  } catch {
    /* ignore */
  }
  if (!isNative) return;
  try {
    await withTimeout((async () => (await secure()).removeItem(SECURE_KEY))());
  } catch {
    /* ignore */
  }
  await idbDel('login').catch(() => undefined);
}
