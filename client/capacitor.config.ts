import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Hiremind AI mobile app (Android + iOS) built from this React project.
 * Set CAP_LAN=1 only while testing against a server on your Wi-Fi over plain http
 * (e.g. VITE_API_URL=http://192.168.1.5:4000). Never ship a build made with it.
 */
const lan = process.env.CAP_LAN === '1';

const config: CapacitorConfig = {
  appId: 'com.hiremind.ai',
  appName: 'Hiremind AI',
  webDir: 'dist',
  server: {
    androidScheme: lan ? 'http' : 'https',
    cleartext: lan,
  },
  android: {
    allowMixedContent: lan,
  },
  ios: {
    contentInset: 'automatic',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: false,
      backgroundColor: '#ffffff',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
  },
};

export default config;
