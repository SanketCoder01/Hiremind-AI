import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { api, ApiError } from './api';

/** Fetch JSON from the API with loading / error / reload state. */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const n = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await api.get<T>(path);
      if (n === seq.current) setData(d);
    } catch (e) {
      if (n === seq.current) setError(e instanceof ApiError ? e.message : 'Something went wrong');
    } finally {
      if (n === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

/** Global meta (states, skills, LLM status) — cached for the session. */
let metaCache: Meta | null = null;
export interface Meta {
  states: string[];
  stateRegions: Record<string, string>;
  cities: string[];
  skillCategories: string[];
  skills: { name: string; category: string }[];
  llm: { available: boolean; provider: string | null; model: string | null };
}
export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(metaCache);
  useEffect(() => {
    if (metaCache) return;
    api
      .get<Meta>('/meta')
      .then((m) => {
        metaCache = m;
        setMeta(m);
      })
      .catch(() => undefined);
  }, []);
  return meta;
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} — Hiremind` : 'Hiremind';
  }, [title]);
}

export const useReduced = () => !!useReducedMotion();

/** Poll unread notification count. */
export function useUnreadCount(enabled: boolean) {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    if (!enabled) return;
    api
      .get<{ unread: number }>('/notifications/unread-count')
      .then((r) => setCount(r.unread))
      .catch(() => undefined);
  }, [enabled]);
  useEffect(() => {
    load();
    if (!enabled) return;
    const t = setInterval(load, 30000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    window.addEventListener('tl:notifications', onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('tl:notifications', onFocus);
    };
  }, [enabled, load]);
  return count;
}

export const notifyBadgeRefresh = () => window.dispatchEvent(new Event('tl:notifications'));

/** Ids that appeared since the previous data load (used to animate newly added cards). */
export function useFreshIds(items: { id: string }[] | undefined | null) {
  const prev = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!items) return;
    const ids = new Set(items.map((i) => i.id));
    if (prev.current) {
      const added = [...ids].filter((id) => !prev.current!.has(id));
      if (added.length) {
        setFresh(new Set(added));
        const t = setTimeout(() => setFresh(new Set()), 3200);
        prev.current = ids;
        return () => clearTimeout(t);
      }
    }
    prev.current = ids;
  }, [items]);
  return fresh;
}
