# Hiremind AI — Android & iOS app

The mobile app is the same React website, packaged as a real app with **Capacitor 8**.
Every feature works the same: candidate and recruiter logins, dashboards, resume upload,
auto-fill, matching, shortlists, messages and real-time updates.

```
client/
  android/              ← Android Studio project (build the APK here)
  ios/                  ← Xcode project (needs a Mac)
  assets/               ← source icon + splash images (from the Hiremind AI logo)
  capacitor.config.ts   ← app name "Hiremind AI", id com.hiremind.ai
  src/lib/native.ts     ← app-only code (server address, back button, status bar)
```

---

## 1. What you need (Windows)

- **Node.js 22 or newer** (you already have it).
- **Android Studio** (latest), from https://developer.android.com/studio. Install it with the default
  options; it brings its own Java and Android SDK.
- An Android phone with **USB debugging** turned on (Settings → About phone → tap *Build number* 7 times →
  Developer options → USB debugging), or use the emulator inside Android Studio.

## 2. Put the server online first

The app runs on the phone, so it cannot use `localhost`. It talks to your **live server**.
Publish the project first (see the README), then note its address, for example `https://hiremind.onrender.com`.

## 3. Tell the app where the server is

Create a file **`client/.env.mobile`** (next to `package.json`) containing your address:

```
VITE_API_URL=https://hiremind.onrender.com
VITE_SITE_URL=https://hiremind.onrender.com
```

(Use your own address, with `https://` and no `/` at the end. A ready template is in `client/.env.mobile.example`.)

## 4. Build and run

```powershell
cd client
npm install
npm run android
```

This builds the website for mobile, copies it into the Android project and opens **Android Studio**.
Wait for "Gradle sync" to finish the first time (a few minutes), pick your phone or an emulator at the
top, and press the green **Run ▶** button. The Hiremind AI app opens on the phone.

### Make an APK to share

In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
The file appears at `client/android/app/build/outputs/apk/debug/app-debug.apk`. Send it to any Android
phone and install it (allow "Install unknown apps" when asked).

### Publish on Google Play (optional)

**Build → Generate Signed Bundle / APK → Android App Bundle**, create a signing key (keep it safe — you need
the same key for every update), then upload the `.aab` in the Google Play Console
(one-time ₹2,000 / $25 developer fee). Before each update, raise `versionCode` and `versionName` in
`client/android/app/build.gradle`.

## 5. After changing the code

Run `npm run mobile:build` in `client`, then press **Run ▶** again in Android Studio.

## 6. Test on your phone without publishing the server (optional)

1. Phone and laptop on the same Wi-Fi. Find the laptop's IP with `ipconfig` (e.g. `192.168.1.5`).
2. Start the project as usual with `npm run dev`. Allow Node.js through Windows Firewall when asked.
3. In `client/.env.mobile` put `VITE_API_URL=http://192.168.1.5:4000` (same for `VITE_SITE_URL`).
4. Build with plain-http allowed, in PowerShell:
   ```powershell
   $env:CAP_LAN="1"; npm run android
   ```
Do not share an APK built this way. Remove `CAP_LAN` (close the PowerShell window) and switch back to the https address for real builds.

## 7. iOS (later, on a Mac)

Copy the project to a Mac with **Xcode** installed, then:

```bash
cd client
npm install
npm run ios
```

In Xcode select the **App** target → *Signing & Capabilities* → choose your Apple ID team, pick an iPhone
and press **Run**. Publishing on the App Store needs an Apple Developer account ($99 / year).

## 8. Changing the icon or splash screen

Replace the PNGs in `client/assets/` (same names and sizes), then run in `client`:

```powershell
npx @capacitor/assets generate --iconBackgroundColor "#0a1240" --splashBackgroundColor "#ffffff" --splashBackgroundColorDark "#0a1240"
```

## 9. Differences inside the app

| Feature | In the app |
|---|---|
| Shortlist "Download PDF" | Phones cannot print from inside an app, so the button is replaced by a note: open the report on the website to save the PDF. |
| Browser pop-up notifications | Not used in the app; in-app notifications and the real-time bell still work. |
| E-mail verification / password reset | The link opens the website in the phone's browser. After verifying, log in inside the app. |
| Android back button | Goes back one page; on the first page it closes the app. |

## 10. Server settings

Nothing new is required. The server already accepts requests from the app
(`https://localhost` on Android, `capacitor://localhost` on iOS) in addition to `CLIENT_URL`.
To allow another website address too, add `CORS_ORIGINS=https://second-domain.com` to the server settings.
