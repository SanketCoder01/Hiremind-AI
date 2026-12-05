/**
 * Puts the newest Android build on the website's download button.
 *   npm run publish-apk
 * Copies the signed release APK (or the debug APK if there is no release yet) to
 * client/public/downloads/hiremind-ai.apk and writes app.json (version, size, date).
 * Then commit + push: Render redeploys and the website serves the new app.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mobile = resolve(here, '..');
const out = resolve(mobile, '../client/public/downloads');
const candidates = [join(mobile, 'android/app/release/app-release.apk'), join(mobile, 'android/app/build/outputs/apk/release/app-release.apk'), join(mobile, 'android/app/build/outputs/apk/debug/app-debug.apk')]
  .filter(existsSync)
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);

if (!candidates.length) {
  console.error('\nNo APK found. In Android Studio: Build → Generate Signed App Bundle / APK → APK → release (or Build → Build APK(s)).\n');
  process.exit(1);
}
const apk = candidates[0];
const gradle = readFileSync(join(mobile, 'android/app/build.gradle'), 'utf8');
const version = /versionName\s+"([^"]+)"/.exec(gradle)?.[1] || '1.0';
const versionCode = Number(/versionCode\s+(\d+)/.exec(gradle)?.[1] || 1);

mkdirSync(out, { recursive: true });
copyFileSync(apk, join(out, 'hiremind-ai.apk'));
const info = { version, versionCode, sizeBytes: statSync(apk).size, updated: new Date(statSync(apk).mtimeMs).toISOString(), file: '/downloads/hiremind-ai.apk' };
writeFileSync(join(out, 'app.json'), JSON.stringify(info, null, 2) + '\n');

const ageMin = Math.round((Date.now() - statSync(apk).mtimeMs) / 60000);
console.log(`\n✔ Published ${apk.includes('debug') ? 'DEBUG' : 'release'} APK v${version} (${(info.sizeBytes / 1048576).toFixed(1)} MB, built ${ageMin} min ago)`);
console.log('  → client/public/downloads/hiremind-ai.apk + app.json');
console.log('\nNow upload it:  git add -A && git commit -m "New app version" && git push\n');
