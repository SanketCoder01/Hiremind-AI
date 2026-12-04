import { getAccessToken, type Slot } from './supabase';
import { apiUrl, isNative } from './native';

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => (onUnauthorized = fn);

async function request<T>(method: string, path: string, body?: unknown, slot?: Slot): Promise<T> {
  const token = await getAccessToken(slot);
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api${path}`), {
      method,
      headers: { ...(isForm || body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, isNative ? 'Cannot reach the Hiremind server. Check your internet connection and try again.' : 'Cannot reach the Hiremind server. Check that the API is running (npm run dev in /server).');
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data?.fields);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string, slot?: Slot) => request<T>('GET', p, undefined, slot),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
  put: <T>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {}),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b ?? {}),
  del: <T>(p: string, b?: unknown) => request<T>('DELETE', p, b),
  upload: <T>(p: string, file: File, extra: Record<string, string> = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    for (const [k, v] of Object.entries(extra)) fd.append(k, v);
    return request<T>('POST', p, fd);
  },
  /** Authenticated file download (resumes, JD originals). */
  download: async (p: string, fallbackName: string) => {
    const token = await getAccessToken();
    const res = await fetch(`/api${p}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      let msg = 'Download failed';
      try {
        msg = (await res.json()).error || msg;
      } catch {
        /* ignore */
      }
      throw new ApiError(res.status, msg);
    }
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') || '';
    const name = decodeURIComponent(cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1] || fallbackName);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

export const avatarUrl = (p?: string | null) => (p ? `/api/files/avatars/${p}` : null);
