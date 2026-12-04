/** Where the app finds the Hiremind server, plus small native helpers (all safe on the web). */
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'web' | 'android' | 'ios'

const trim = (s: string) => s.replace(/\/+$/, '');

/** Server address. Empty in the browser during development (the Vite proxy forwards /api). */
export const API_BASE = trim((import.meta.env.VITE_API_URL as string | undefined) || '');
export const apiUrl = (path: string) => `${API_BASE}${path}`;

/** Public website address, used in e-mail links (verification, password reset). */
export const siteUrl = () => trim((import.meta.env.VITE_SITE_URL as string | undefined) || API_BASE || window.location.origin);

export const avatarUrl = (p?: string | null) => (p ? apiUrl(`/api/files/avatars/${encodeURIComponent(p)}`) : null);

/** Light vibration on taps (no-op on the web). */
export async function haptic(kind: 'light' | 'medium' | 'success' | 'warning' = 'light') {
  if (!isNative) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
    else if (kind === 'warning') await Haptics.notification({ type: NotificationType.Warning });
    else await Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  } catch {
    /* ignore */
  }
}

/** Open a web page (GitHub, meeting link…) in the in-app browser, or a new tab on the web. */
export async function openUrl(url: string) {
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (isNative) {
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url, presentationStyle: 'popover' });
      return;
    } catch {
      /* fall through */
    }
  }
  window.open(url, '_blank', 'noopener');
}

export async function initNative() {
  if (!isNative) return;
  document.documentElement.classList.add('native', `native-${platform}`);
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Light });
    if (platform === 'android') await StatusBar.setBackgroundColor({ color: '#ffffff' });
  } catch {
    /* ignore */
  }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch {
    /* ignore */
  }
}
