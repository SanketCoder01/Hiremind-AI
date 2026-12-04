/**
 * Runs matching in worker threads (MATCH_CONCURRENCY of them, default 2).
 * If workers cannot start in some environment, matching quietly runs on the main thread.
 */
import { Worker } from 'node:worker_threads';
import { matchCandidates } from '../ai/matchingEngine.js';
import type { CandidateBundle, JDAnalysis } from '../ai/types.js';

type Run = ReturnType<typeof matchCandidates>;
interface Slot {
  worker: Worker;
  version: number;
  busy: boolean;
  pending: Map<number, { resolve: (r: Run) => void; reject: (e: Error) => void }>;
}

const SIZE = Math.max(1, Number(process.env.MATCH_CONCURRENCY || 2));
const slots: Slot[] = [];
const waiting: ((s: Slot) => void)[] = [];
let disabled = process.env.MATCH_WORKERS === 'off';
let seq = 0;

function spawn(): Slot | null {
  try {
    const isTs = import.meta.url.endsWith('.ts');
    const worker = new Worker(new URL(`../workers/matchWorker.${isTs ? 'ts' : 'js'}`, import.meta.url));
    const slot: Slot = { worker, version: -1, busy: false, pending: new Map() };
    worker.on('message', (m: any) => {
      const p = slot.pending.get(m.id);
      if (!p) return;
      slot.pending.delete(m.id);
      m.error ? p.reject(new Error(m.error)) : p.resolve(m.run);
    });
    worker.on('error', (e) => {
      for (const p of slot.pending.values()) p.reject(e as Error);
      slot.pending.clear();
      const i = slots.indexOf(slot);
      if (i >= 0) slots.splice(i, 1);
    });
    worker.unref();
    return slot;
  } catch (e: any) {
    console.warn('[matching] worker threads unavailable, using the main thread:', e?.message || e);
    disabled = true;
    return null;
  }
}

async function acquire(): Promise<Slot | null> {
  const free = slots.find((s) => !s.busy);
  if (free) return (free.busy = true), free;
  if (slots.length < SIZE) {
    const s = spawn();
    if (!s) return null;
    slots.push(s);
    s.busy = true;
    return s;
  }
  return new Promise((resolve) => waiting.push(resolve));
}

function release(s: Slot) {
  const next = waiting.shift();
  if (next) next(s);
  else s.busy = false;
}

export async function matchInBackground(analysis: JDAnalysis, jdText: string, candidates: CandidateBundle[], version: number, limit: number): Promise<Run> {
  if (disabled) return matchCandidates(analysis, jdText, candidates, limit);
  const slot = await acquire();
  if (!slot) return matchCandidates(analysis, jdText, candidates, limit);
  // Keep the process alive while this worker has a job (idle workers never block shutdown).
  slot.worker.ref();
  try {
    if (slot.version !== version) {
      slot.worker.postMessage({ type: 'pool', version, candidates });
      slot.version = version;
    }
    const id = ++seq;
    return await new Promise<Run>((resolve, reject) => {
      slot.pending.set(id, { resolve, reject });
      slot.worker.postMessage({ type: 'match', id, version, analysis, jdText, limit });
    });
  } catch (e: any) {
    // Worker crashed or failed: fall back to the main thread for this run.
    console.warn('[matching] worker failed, running on main thread:', e?.message || e);
    slot.version = -1;
    return matchCandidates(analysis, jdText, candidates, limit);
  } finally {
    slot.worker.unref();
    release(slot);
  }
}
