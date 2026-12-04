# Hiremind AI — Android & iOS app

The mobile app lives in its own folder, **`mobile/`**, with a design made for phones (not the website squeezed
onto a small screen). It talks to the **same server and Supabase** as the website, so accounts, data,
matching and real-time updates are shared: a recruiter on the website and a candidate on the app see each
other's changes live.

```
mobile/
  src/
    screens/auth/        splash, onboarding (swipe), role picker, login, sign-up, forgot password, verify email
    screens/candidate/   home, applications + detail, profile, education/projects/internships/certifications,
                         skills, GitHub links check, resume upload, resume auto-fill, preferences, privacy, interviews
    screens/recruiter/   home dashboard, talent search + filters, candidate profile + notes, jobs (paste/upload JD,
                         analyze, edit requirements), shortlists, match detail + pipeline + interview scheduling,
                         interviews, AI assistant, compare, company profile, activity
    screens/common/      chats + chat thread, notifications (swipe to delete), settings, change password, delete account
    ui/                  app design system: screens with shrinking titles, pull-to-refresh, bottom sheets,
                         toasts, tab bar, charts, logo
    lib/                 server connection, login (Supabase), live updates, screen navigation (swipe back)
  android/               Android Studio project
  ios/                   Xcode project (needs a Mac)
  assets/                icon + splash source images
```

## What makes it feel like an app

- Animated splash with the Hiremind AI logo, swipeable onboarding, role picker.
- Bottom tab bar (Candidate: Home · Jobs · Chats · Profile — Recruiter: Home · Talent · Jobs · Chats · More).
- Screens slide in from the right; **swipe from the left edge** or press the **Android back button** to go back.
- Pull down to refresh, large titles that shrink as you scroll, cards that animate in as you scroll.
- Bottom sheets for forms and actions (drag down to close), haptic feedback on taps, toasts for results.
- Swipe left on a notification to delete it. Floating "Add" buttons. Live unread badges.
- Links (GitHub, meeting links) open in the in-app browser; photo / resume / JD upload uses the phone's picker or camera.

---

## 1. Run it in your browser first (quick check)

```powershell
# terminal 1 — the server, as usual (from the project root)
npm run dev

# terminal 2 — the mobile app
cd mobile
npm install
npm run dev
```

Open http://localhost:5174 in Chrome, press **F12 → Toggle device toolbar (Ctrl+Shift+M)** and pick a phone
(e.g. Pixel 7). Log in with any candidate or recruiter account.

## 2. Put the server online

The installed app runs on the phone, so it needs your **live** server address (e.g. `https://hiremind.onrender.com`).
Publish the website/server first (see the README).

## 3. Tell the app where the server is

In the `mobile` folder, rename **`env.example.txt`** to **`.env`** and put your address in it:

```
VITE_API_URL=https://hiremind.onrender.com
VITE_SITE_URL=https://hiremind.onrender.com
```

## 4. Build the Android app

1. Install **Android Studio** (https://developer.android.com/studio) with default options.
2. In PowerShell:
   ```powershell
   cd mobile
   npm install
   npm run android
   ```
   This builds the app, copies it into `mobile/android` and opens Android Studio.
3. Wait for **Gradle sync** to finish (first time: several minutes; accept any "Install" prompts).
4. Pick your phone (USB debugging on) or an emulator at the top and press **Run ▶**.

**APK to share:** Android Studio → **Build → Build Bundle(s) / APK(s) → Build APK(s)** →
`mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

**Google Play:** **Build → Generate Signed Bundle / APK → Android App Bundle**, then upload the `.aab`
in the Play Console. Raise `versionCode` / `versionName` in `mobile/android/app/build.gradle` for each update.

After changing app code: run `npm run android` again (or `npm run sync`, then Run ▶ in Android Studio).

> If Android Studio still has the old **`client/android`** project open, close it (File → Close Project).
> The real app is now `mobile/android`.

## 5. Test on your phone without publishing (optional)

Phone and laptop on the same Wi-Fi; find the laptop IP with `ipconfig` (e.g. `192.168.1.5`).
Put `VITE_API_URL=http://192.168.1.5:4000` (and the same for `VITE_SITE_URL`) in `mobile/.env`, start the server
with `npm run dev`, allow Node.js through Windows Firewall, then:

```powershell
cd mobile
$env:CAP_LAN="1"; npm run android
```

Never share an APK built with `CAP_LAN=1`.

## 6. iOS (on a Mac)

```bash
cd mobile
npm install
npm run ios
```
In Xcode: select **App** → *Signing & Capabilities* → your Apple ID team → pick an iPhone → **Run**.
App Store publishing needs an Apple Developer account ($99/year).

## 7. Icon and splash screen

Source images are in `mobile/assets/` (made from the Hiremind AI logo). To change them, replace the PNGs
(same names and sizes) and run `npm run assets` in `mobile`.

---

## 8. Phone notifications

The app asks once ("Never miss an update") after login. Users can also turn notifications on in
**Settings → Phone notifications**. Shortlists, status changes, interview invites and messages are notified.

| Situation | How it arrives | Needs |
|---|---|---|
| App open | In-app banner, instantly (Realtime) | nothing |
| App in the background (still running) | Phone notification from the app | nothing |
| App fully closed | **Push notification** from the server (Firebase Cloud Messaging) | Firebase set up (below) |

### Turn on push notifications (free, ~10 minutes)

1. Go to https://console.firebase.google.com → **Add project** → name it `Hiremind AI` (Analytics optional).
2. **Add app → Android** → package name **`com.hiremind.ai`** → Register → **download `google-services.json`**
   → put it in **`mobile/android/app/`** (next to `build.gradle`). Skip the remaining SDK steps.
3. Firebase → ⚙ **Project settings → Service accounts → Generate new private key** → a JSON file downloads.
   Keep it secret. On your server host (e.g. Render → Environment) add
   `FIREBASE_SERVICE_ACCOUNT` = the whole JSON on one line. Redeploy. `https://<server>/api/health` then shows `"push": true`.
4. In `mobile/.env` add `VITE_FCM=1` and rebuild the app (section 9).

The server stores each phone's token (`device_tokens` table, created automatically on server start), sends a push
for every notification, and removes tokens of uninstalled apps. Logging out removes that phone.

---

## 9. Build the Play Store release (AAB)

> ⚠ Do **not** upload an AAB built with your laptop address (`http://10.x.x.x:4000`) or with `CAP_LAN=1`.
> It only works on your Wi-Fi, and plain `http` is flagged by Play. Always build the release against your **https** server.

1. Server online at https (Render etc.), Supabase **Site URL / Redirect URLs** set to it.
2. `mobile/.env`:
   ```
   VITE_API_URL=https://your-server.onrender.com
   VITE_SITE_URL=https://your-server.onrender.com
   VITE_FCM=1
   ```
   (`VITE_FCM=0` if you skipped Firebase.)
3. Open a **new** PowerShell window (so `CAP_LAN` is not set), then:
   ```powershell
   cd "C:\Users\SANKET\Downloads\Final Year Project\mobile"
   npm install
   npm run android
   ```
4. Android Studio → **Build → Generate Signed App Bundle / APK → Android App Bundle** → use your keystore
   (keep the `.jks` file and passwords safe — every update must use the same key) → **release** → Create.
   Output: `mobile/android/app/release/app-release.aab`.
5. Each new upload needs a higher `versionCode` in `mobile/android/app/build.gradle` (1 → 2 → 3 …) and a new `versionName`.

## 10. Play Console checklist

- **Testing first:** new personal developer accounts must run a **closed test with at least 12 testers for 14 days in a row**
  before production. Upload the AAB to *Testing → Closed testing*, add 12+ testers (Gmail addresses), keep them opted in.
- **Privacy policy URL:** `https://your-server.onrender.com/privacy`
- **Account deletion** (required): in the app *Settings → Delete account*; on the web: log in → *Settings → Delete account*.
  Give `https://your-server.onrender.com/login` as the deletion URL and explain those steps.
- **App access:** login is required — give reviewers one **candidate** and one **recruiter** test account (email + password).
- **Data safety form:** collects name, email, optional phone, profile photo, resume/documents, messages; data is
  encrypted in transit (https); users can delete their account and data. Not sold, not used for ads.
- **Content rating** questionnaire, **target audience 18+**, category *Business*, contact email.
- **Store listing:** short + full description, app icon 512×512 (`mobile/assets/icon-only.png`, resize),
  feature graphic 1024×500, at least 2 phone screenshots.

## 11. Notes

- **E-mail verification / password reset** links open the website in the phone's browser; after that, log in inside the app.
- **Shortlist PDF report** is available on the website (phones cannot print from inside an app).
- The server already accepts requests from the app (`https://localhost` on Android, `capacitor://localhost` on iOS).
