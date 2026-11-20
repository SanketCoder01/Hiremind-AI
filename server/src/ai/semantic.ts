/**
 * Lightweight lexical-semantic similarity (TF-IDF cosine with skill-alias normalisation).
 * It is a ranking signal only (10% weight) and can NEVER compensate for an unmet
 * mandatory requirement, because ineligible candidates are excluded before ranking.
 * Swap `similarityScores` for an embedding model in production if desired.
 */
import { detectSkillsInText } from './taxonomy.js';

const STOP = new Set(
  'a an the and or of to in for on with at by from as is are be was were will this that it its we you our your they their i he she them us not no but if then than so such into about over under within using use used work working team role job candidate candidates experience years year strong good knowledge ability skills skill required preferred plus must have has should can etc'.split(' ')
);

export function tokenize(text: string): string[] {
  const base = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#. ]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t.length > 1 && !STOP.has(t));
  // Add canonical skill tokens so "ReactJS" and "React.js" align.
  const skills = detectSkillsInText(text).map((h) => 'skill:' + h.skill.toLowerCase());
  return [...base, ...skills, ...skills];
}

export function similarityScores(query: string, docs: { id: string; text: string }[]): Map<string, number> {
  const docTokens = docs.map((d) => ({ id: d.id, toks: tokenize(d.text) }));
  const df = new Map<string, number>();
  for (const d of docTokens) for (const t of new Set(d.toks)) df.set(t, (df.get(t) || 0) + 1);
  const N = docTokens.length + 1;
  const idf = (t: string) => Math.log(1 + N / (1 + (df.get(t) || 0)));
  const vec = (toks: string[]) => {
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    const v = new Map<string, number>();
    let norm = 0;
    for (const [t, f] of tf) {
      const w = (1 + Math.log(f)) * idf(t);
      v.set(t, w);
      norm += w * w;
    }
    return { v, norm: Math.sqrt(norm) || 1 };
  };
  const q = vec(tokenize(query));
  const out = new Map<string, number>();
  for (const d of docTokens) {
    const dv = vec(d.toks);
    let dot = 0;
    for (const [t, w] of q.v) dot += w * (dv.v.get(t) || 0);
    out.set(d.id, dot / (q.norm * dv.norm));
  }
  return out;
}
