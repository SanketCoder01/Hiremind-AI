/**
 * Background thread for JD matching. Matching thousands of candidates takes seconds of pure
 * CPU; running it here keeps the API responsive for every other user meanwhile.
 * The candidate pool is sent once per version and kept in the worker's memory.
 */
import { parentPort } from 'node:worker_threads';
import { matchCandidates } from '../ai/matchingEngine.js';
import type { CandidateBundle, JDAnalysis } from '../ai/types.js';

let pool: CandidateBundle[] = [];
let poolVersion = -1;

parentPort!.on('message', (msg: any) => {
  if (msg.type === 'pool') {
    pool = msg.candidates;
    poolVersion = msg.version;
    return;
  }
  if (msg.type === 'match') {
    try {
      if (msg.version !== poolVersion) throw new Error('candidate pool out of date');
      const run = matchCandidates(msg.analysis as JDAnalysis, msg.jdText, pool, msg.limit);
      parentPort!.postMessage({ id: msg.id, run });
    } catch (e: any) {
      parentPort!.postMessage({ id: msg.id, error: e?.message || String(e) });
    }
  }
});
