/**
 * Links that open the app: hiremind://login?verified=1 (after e-mail verification on the website)
 * and hiremind://login?reset=1 (after a password reset). Screens listen with useDeepLink().
 */
import { useEffect, useRef } from 'react';
import { isNative } from './env';

export interface DeepLink {
  path: string;
  verified: boolean;
  reset: boolean;
}

function parse(url: string): DeepLink | null {
  if (!url.startsWith('hiremind://')) return null;
  const rest = url.slice('hiremind://'.length);
  const [path, q = ''] = rest.split('?');
  const p = new URLSearchParams(q);
  return { path: path || '', verified: p.get('verified') === '1', reset: p.get('reset') === '1' };
}

let last: DeepLink | null = null;
const emit = (l: DeepLink) => {
  last = l;
  window.dispatchEvent(new CustomEvent('hm:deeplink', { detail: l }));
};

export async function initDeepLinks() {
  if (!isNative) return;
  try {
    const { App } = await import('@capacitor/app');
    App.addListener('appUrlOpen', ({ url }) => {
      const l = parse(url);
      if (l) emit(l);
    });
    const launch = await App.getLaunchUrl();
    const l = launch?.url ? parse(launch.url) : null;
    if (l) setTimeout(() => emit(l), 1800); // after the splash
  } catch {
    /* ignore */
  }
}

/** The most recent link (e.g. the one that launched the app), consumed once. */
export function takeLastDeepLink() {
  const l = last;
  last = null;
  return l;
}

export function useDeepLink(cb: (l: DeepLink) => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    const h = (e: Event) => ref.current((e as CustomEvent).detail as DeepLink);
    window.addEventListener('hm:deeplink', h);
    return () => window.removeEventListener('hm:deeplink', h);
  }, []);
}
