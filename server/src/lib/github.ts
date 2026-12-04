/**
 * GitHub evidence check.
 * For a GitHub link the server asks the public GitHub API whether the repository (or profile)
 * exists and which languages it actually uses, then compares them with the languages the
 * candidate claims for that project. Results are stored with the project so recruiters see
 * "GitHub verified", "Language mismatch", "Repository not found" and so on.
 *
 * The matching engine is unchanged: this is an extra, clearly-labelled trust signal.
 * Optional: set GITHUB_TOKEN in server/.env to raise GitHub's rate limit (60 → 5,000 per hour).
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import { canonicalSkill, detectSkillsInText, skillDef } from '../ai/taxonomy.js';

export type LinkStatus = 'verified' | 'mismatch' | 'not_found' | 'unreachable' | 'not_github' | 'reachable' | 'error';

export interface LinkCheck {
  url: string;
  status: LinkStatus;
  checkedAt: string;
  repo?: { fullName: string; description?: string | null; stars: number; pushedAt?: string | null; languages: string[]; topics: string[] } | null;
  profile?: { login: string; publicRepos: number; followers: number; languages: string[] } | null;
  matchedSkills: string[];
  unmatchedSkills: string[];
  message: string;
}

// GitHub language names that differ from our skill names.
const LANG_MAP: Record<string, string> = {
  'jupyter notebook': 'Python',
  scss: 'CSS',
  sass: 'CSS',
  less: 'CSS',
  vue: 'Vue.js',
  'objective-c': 'Objective-C',
};

const isLanguage = (skill: string) => skillDef(skill)?.category === 'Programming Languages' || ['HTML', 'CSS'].includes(skill);

// ---------- SSRF protection ----------
// Candidates control these URLs, so the server must never be tricked into requesting its own
// machine or private network (e.g. http://localhost:4000, 192.168.x.x, cloud metadata at
// 169.254.169.254). Only public http(s) addresses are fetched, and every redirect is re-checked.
function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('blocked');
  }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw new Error('blocked');
  if (u.port && !['80', '443', ''].includes(u.port)) throw new Error('blocked');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new Error('blocked');
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
  if (!addrs.length || addrs.some(isPrivateIp)) throw new Error('blocked');
  return u;
}

/** GET a public URL, following at most 3 redirects, each one checked again. */
async function safeFetch(url: string): Promise<Response> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'hiremind-evidence-check' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location')!, current).toString();
      continue;
    }
    return res;
  }
  throw new Error('too many redirects');
}

export function parseGithubUrl(raw: string): { owner: string; repo?: string } | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!/^(www\.)?github\.com$/i.test(u.hostname)) return null;
    const [owner, repo] = u.pathname.split('/').filter(Boolean);
    if (!owner || ['orgs', 'topics', 'search', 'features', 'about'].includes(owner.toLowerCase())) return null;
    // GitHub names only use letters, digits, '-', '_' and '.'.
    const ok = (x: string) => /^[A-Za-z0-9_.-]{1,100}$/.test(x) && x !== '.' && x !== '..';
    const name = repo ? repo.replace(/\.git$/i, '') : undefined;
    if (!ok(owner) || (name !== undefined && !ok(name))) return null;
    return { owner, repo: name };
  } catch {
    return null;
  }
}

async function gh(path: string): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'hiremind-evidence-check' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(8000) });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* empty */
  }
  return { status: res.status, body };
}

const toSkills = (names: string[]) => [...new Set(names.map((n) => LANG_MAP[n.toLowerCase()] || canonicalSkill(n)))];

/** Compare what the repo shows with what the candidate claims. */
function compare(claimed: string[], signals: string[]) {
  const sig = new Set(signals.map((s) => s.toLowerCase()));
  const canon = [...new Set(claimed.map(canonicalSkill))];
  const matched = canon.filter((s) => sig.has(s.toLowerCase()));
  // Only languages can be checked reliably against GitHub's language list.
  const unmatched = canon.filter((s) => isLanguage(s) && !sig.has(s.toLowerCase()));
  return { matched, unmatched };
}

/** Check one link. `claimed` = technologies the candidate listed for it. */
export async function checkLink(url: string, claimed: string[] = []): Promise<LinkCheck> {
  const base = { url, checkedAt: new Date().toISOString(), matchedSkills: [] as string[], unmatchedSkills: [] as string[] };
  const parsed = parseGithubUrl(url);
  try {
    if (!parsed) {
      // Not GitHub: only check that the page loads.
      let res: Response;
      try {
        res = await safeFetch(url);
      } catch (e: any) {
        if (e?.message === 'blocked') return { ...base, status: 'unreachable', message: 'This link points to a private or local address, so it was not checked.' };
        throw e;
      }
      // Do not download large pages: only the status matters.
      res.body?.cancel().catch(() => undefined);
      return res.ok
        ? { ...base, status: 'reachable', message: 'The page loads. (Only GitHub links can be checked for languages.)' }
        : { ...base, status: res.status === 404 ? 'not_found' : 'unreachable', message: `The page returned HTTP ${res.status}.` };
    }

    if (parsed.repo) {
      const r = await gh(`/repos/${parsed.owner}/${parsed.repo}`);
      if (r.status === 404) return { ...base, status: 'not_found', message: 'This repository does not exist or is private.' };
      if (r.status === 403 || r.status === 429) return { ...base, status: 'error', message: 'GitHub rate limit reached. Try again later (or set GITHUB_TOKEN on the server).' };
      if (r.status !== 200) return { ...base, status: 'error', message: `GitHub returned HTTP ${r.status}.` };
      const langs = await gh(`/repos/${parsed.owner}/${parsed.repo}/languages`);
      const languages = langs.status === 200 && langs.body ? Object.keys(langs.body) : r.body.language ? [r.body.language] : [];
      const topics: string[] = Array.isArray(r.body.topics) ? r.body.topics : [];
      const textSkills = detectSkillsInText(`${r.body.name || ''} ${r.body.description || ''} ${topics.join(' ')}`).map((h) => h.skill);
      const signals = [...toSkills(languages), ...toSkills(topics), ...textSkills];
      const { matched, unmatched } = compare(claimed, signals);
      const claimedLangs = [...new Set(claimed.map(canonicalSkill))].filter(isLanguage);
      const status: LinkStatus = claimedLangs.length && !claimedLangs.some((l) => matched.includes(l)) ? 'mismatch' : 'verified';
      return {
        ...base,
        status,
        repo: { fullName: r.body.full_name, description: r.body.description, stars: Number(r.body.stargazers_count || 0), pushedAt: r.body.pushed_at || null, languages: toSkills(languages), topics },
        matchedSkills: matched,
        unmatchedSkills: unmatched,
        message:
          status === 'verified'
            ? matched.length
              ? `Repository found. GitHub confirms: ${matched.join(', ')}.`
              : 'Repository found.'
            : `Repository found, but its languages (${toSkills(languages).join(', ') || 'none detected'}) do not include the claimed ${claimedLangs.join(', ')}.`,
      };
    }

    // Profile link: look at the user's public repositories.
    const u = await gh(`/users/${parsed.owner}`);
    if (u.status === 404) return { ...base, status: 'not_found', message: 'This GitHub account does not exist.' };
    if (u.status === 403 || u.status === 429) return { ...base, status: 'error', message: 'GitHub rate limit reached. Try again later (or set GITHUB_TOKEN on the server).' };
    if (u.status !== 200) return { ...base, status: 'error', message: `GitHub returned HTTP ${u.status}.` };
    const repos = await gh(`/users/${parsed.owner}/repos?per_page=100&sort=pushed`);
    const list: any[] = repos.status === 200 && Array.isArray(repos.body) ? repos.body.filter((x) => !x.fork) : [];
    const languages = toSkills(list.map((x) => x.language).filter(Boolean));
    const { matched, unmatched } = compare(claimed, languages);
    return {
      ...base,
      status: 'verified',
      profile: { login: u.body.login, publicRepos: Number(u.body.public_repos || 0), followers: Number(u.body.followers || 0), languages },
      matchedSkills: matched,
      unmatchedSkills: unmatched,
      message: `GitHub account found with ${u.body.public_repos || 0} public repositories${languages.length ? ` (${languages.slice(0, 6).join(', ')})` : ''}.`,
    };
  } catch (e: any) {
    return { ...base, status: 'unreachable', message: e?.name === 'TimeoutError' ? 'The link did not respond in time.' : 'Could not reach the link from the server.' };
  }
}
