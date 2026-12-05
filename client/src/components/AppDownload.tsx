/**
 * "Download our mobile app" section. The button always serves the latest APK
 * (/downloads/hiremind-ai.apk). Version, size and date come from /downloads/app.json,
 * which `npm run publish-apk` (in /mobile) writes together with the APK.
 */
import { useEffect, useState } from 'react';
import { Download, BellRing, Wand2, Smartphone, ShieldCheck, Apple, CheckCircle2 } from 'lucide-react';
import { Reveal } from './fx';

interface AppInfo {
  version: string;
  versionCode: number;
  sizeBytes: number;
  updated: string;
}

const APK = '/downloads/hiremind-ai.apk';

export function AppDownload() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [available, setAvailable] = useState(true);
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);

  useEffect(() => {
    fetch('/downloads/app.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setInfo)
      .catch(() => setAvailable(false));
  }, []);

  const meta = info ? [`Version ${info.version}`, `${(info.sizeBytes / 1024 / 1024).toFixed(1)} MB`, `Updated ${new Date(info.updated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`].join(' · ') : null;

  return (
    <section id="download" className="scroll-mt-20 px-4 py-20 sm:px-6">
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#eef4ff] via-white to-[#f4edff] px-6 py-14 ring-1 ring-line sm:px-12 lg:grid-cols-[1.05fr_1fr]">
        <Reveal>
          <p className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[13px] font-semibold text-[#1767f0] ring-1 ring-[#dbe7ff]">
            <Smartphone className="size-4" /> Mobile app
          </p>
          <h2 className="mt-4 text-[32px] font-semibold leading-tight text-ink sm:text-[42px]">Hiremind AI in your pocket</h2>
          <p className="mt-3 max-w-lg text-[16px] leading-relaxed text-muted">
            The full Hiremind experience, designed for phones — for candidates and recruiters. Get notified the moment you are shortlisted, chat with recruiters, and review shortlists on the go.
          </p>
          <ul className="mt-6 grid max-w-lg gap-3 sm:grid-cols-2">
            {[
              { icon: <BellRing />, t: 'Instant notifications' },
              { icon: <Wand2 />, t: 'Resume auto-fill' },
              { icon: <CheckCircle2 />, t: 'Live application status' },
              { icon: <ShieldCheck />, t: 'Same secure account' },
            ].map((f) => (
              <li key={f.t} className="flex items-center gap-2.5 text-[14.5px] font-medium text-ink">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white text-[#1767f0] shadow-sm ring-1 ring-line [&_svg]:size-4">{f.icon}</span>
                {f.t}
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {available ? (
              <a
                href={APK}
                download="HiremindAI.apk"
                className="inline-flex h-14 items-center gap-3 rounded-2xl bg-gradient-to-r from-[#1767f0] to-[#8b3dff] px-6 text-[16px] font-semibold text-white shadow-[0_12px_30px_-10px_rgba(23,103,240,.6)] transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Download className="size-5" />
                <span className="text-left leading-tight">
                  <span className="block text-[11.5px] font-medium opacity-80">Download for</span>
                  Android
                </span>
              </a>
            ) : (
              <span className="inline-flex h-14 items-center gap-3 rounded-2xl bg-line px-6 text-[15px] font-semibold text-muted">
                <Download className="size-5" /> Android app coming soon
              </span>
            )}
            <span className="inline-flex h-14 items-center gap-3 rounded-2xl border border-line bg-white px-5 text-[15px] font-semibold text-muted">
              <Apple className="size-5" />
              <span className="text-left leading-tight">
                <span className="block text-[11.5px] font-medium">iPhone</span>
                Coming soon
              </span>
            </span>
          </div>
          {meta && <p className="mt-3 text-[13px] text-muted">{meta}</p>}

          <ol className="mt-6 max-w-lg space-y-2 text-[13.5px] text-body">
            {[
              isAndroid ? 'Tap “Download for Android”.' : 'Open this page on your Android phone, or download here and send the file to your phone.',
              'Open the downloaded file and allow “Install unknown apps” when Android asks.',
              'Open Hiremind AI and log in with your existing account.',
            ].map((s, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-white">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
          {isIOS && <p className="mt-4 rounded-xl bg-white px-4 py-3 text-[13.5px] text-muted ring-1 ring-line">The iPhone version is coming soon. Meanwhile, this website works great on your iPhone browser.</p>}
        </Reveal>

        <Reveal className="relative mx-auto h-[520px] w-full max-w-[460px]">
          <div className="absolute left-0 top-8 w-[230px] -rotate-6 sm:w-[250px]">
            <Phone src="/downloads/app-recruiter.webp" alt="Hiremind AI app — recruiter home" />
          </div>
          <div className="absolute right-0 top-0 w-[240px] rotate-3 sm:w-[260px]">
            <Phone src="/downloads/app-candidate.webp" alt="Hiremind AI app — candidate home" />
          </div>
          <div className="absolute bottom-6 left-1/2 flex w-[270px] -translate-x-1/2 items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-2xl">
            <img src="/favicon.svg" alt="" className="size-9 rounded-xl" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold">You’ve been shortlisted! 🎉</p>
              <p className="truncate text-[12px] text-white/70">Full Stack Developer · TechNova</p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Phone({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="overflow-hidden rounded-[2.2rem] border-[9px] border-ink bg-ink shadow-[0_30px_60px_-20px_rgba(10,18,64,.45)]">
      <img src={src} alt={alt} loading="lazy" className="block aspect-[390/844] w-full rounded-[1.6rem] object-cover object-top" />
    </div>
  );
}
