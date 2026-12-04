/**
 * Mobile app support (Capacitor). The same React code runs as the website and inside the
 * Android / iOS app. In the app the pages are loaded from the phone itself, so API calls
 * must go to the live server (VITE_API_URL) and e-mail links must point at the live website.
 */
import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'web' | 'android' | 'ios'

const trim = (s: string) => s.replace(/\/+$/, '');

/** Base URL of the API server. Empty on the website (same origin, Vite proxy in dev). */
export const API_BASE = trim((import.meta.env.VITE_API_URL as string | undefined) || '');

/** Turn '/api/...' into a full URL when running inside the app. */
export const apiUrl = (path: string) => `${API_BASE}${path}`;

/** Public website address, used in verification / password-reset e-mails. */
export const siteUrl = () => trim((import.meta.env.VITE_SITE_URL as string | undefined) || (isNative ? API_BASE : window.location.origin));

/** Native-only setup: Android back button, status bar, splash screen. Safe to call on the web. */
export async function initNative() {
  if (!isNative) return;
  document.documentElement.classList.add('native-app', `native-${platform}`);
  if (!API_BASE) console.error('[Hiremind] VITE_API_URL is not set — the app cannot reach the server. See MOBILE_APP.md.');
  try {
    const { App } = await import('@capacitor/app');
    App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.history.length > 1) window.history.back();
      else App.exitApp();
    });
  } catch {
    /* plugin missing: ignore */
  }
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Light });
    if (platform === 'android') await StatusBar.setBackgroundColor({ color: '#ffffff' });
  } catch {
    /* ignore */
  }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {
    /* ignore */
  }
}
