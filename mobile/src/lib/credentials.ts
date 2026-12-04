/**
 * "Remember me": the last account's email + password, kept in the phone's secure storage
 * (Android Keystore / iOS Keychain, encrypted by the OS). Never in plain localStorage.
 * In the browser (development) only the email is remembered.
 */
import { isNative } from './env';
import type { Role } from './types';

export interface SavedLogin {
  email: string;
  password: string;
  role: Role;
}
const KEY = 'login';
const WEB_KEY = 'hiremind-saved-email';
let prefixSet = false;

async function store() {
  const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
  if (!prefixSet) {
    await SecureStorage.setKeyPrefix('hiremind_');
    prefixSet = true;
  }
  return SecureStorage;
}

export async function getSavedLogin(): Promise<SavedLogin | null> {
  try {
    if (isNative) {
      const raw = await (await store()).getItem(KEY);
      if (!raw) return null;
      const v = JSON.parse(raw) as SavedLogin;
      return v?.email ? v : null;
    }
    const raw = localStorage.getItem(WEB_KEY);
    return raw ? { ...(JSON.parse(raw) as { email: string; role: Role }), password: '' } : null;
  } catch {
    return null;
  }
}

export async function saveLogin(v: SavedLogin) {
  try {
    if (isNative) await (await store()).setItem(KEY, JSON.stringify(v));
    else localStorage.setItem(WEB_KEY, JSON.stringify({ email: v.email, role: v.role }));
  } catch {
    /* ignore */
  }
}

/** Keep the saved login in step after a password change. */
export async function updateSavedPassword(password: string) {
  const cur = await getSavedLogin();
  if (cur && isNative) await saveLogin({ ...cur, password });
}

export async function forgetLogin() {
  try {
    if (isNative) await (await store()).removeItem(KEY);
    else localStorage.removeItem(WEB_KEY);
  } catch {
    /* ignore */
  }
}
