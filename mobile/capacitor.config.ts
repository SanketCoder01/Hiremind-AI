import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Hiremind AI — Android & iOS app.
 * Set CAP_LAN=1 only while testing against a server on your Wi-Fi over plain http
 * (VITE_API_URL=http://192.168.x.x:4000). Never share a build made with it.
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
    contentInset: 'never',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#ffffff',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_hiremind',
      iconColor: '#1767F0',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#ffffff',
    },
  },
};

export default config;
