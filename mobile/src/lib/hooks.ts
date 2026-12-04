import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errMsg } from './api';

/** GET an API path with loading / error / reload. Keeps old data while reloading. */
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
      if (n === seq.current) setError(errMsg(e));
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

export interface Meta {
  states: string[];
  stateRegions: Record<string, string>;
  cities: string[];
  skillCategories: string[];
  skills: { name: string; category: string }[];
}
let metaCache: Meta | null = null;
export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(metaCache);
  useEffect(() => {
    if (metaCache) return;
    api
      .get<Meta>('/meta')
      .then((m) => setMeta((metaCache = m)))
      .catch(() => undefined);
  }, []);
  return meta;
}

/** Unread counts for the tab bar / bell, refreshed live. */
export function useBadges(enabled: boolean) {
  const [n, setN] = useState({ notifications: 0, messages: 0 });
  const load = useCallback(() => {
    if (!enabled) return;
    Promise.all([api.get<{ unread: number }>('/notifications/unread-count').catch(() => ({ unread: 0 })), api.get<{ unread: number }>('/messages/unread-count').catch(() => ({ unread: 0 }))]).then(([a, b]) =>
      setN({ notifications: a.unread || 0, messages: b.unread || 0 })
    );
  }, [enabled]);
  useEffect(() => {
    load();
    if (!enabled) return;
    const t = setInterval(load, 30000);
    window.addEventListener('hm:badges', load);
    document.addEventListener('visibilitychange', load);
    return () => {
      clearInterval(t);
      window.removeEventListener('hm:badges', load);
      document.removeEventListener('visibilitychange', load);
    };
  }, [enabled, load]);
  return n;
}

export const refreshBadges = () => window.dispatchEvent(new Event('hm:badges'));

export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
