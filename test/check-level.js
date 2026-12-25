// Checks some levels the way `npm test` does and prints what fails. For designing levels: faster than the whole suite.
// Use: node test/check-level.js 16 17 18   (level numbers in the list, from 0) or  node test/check-level.js "Pluck"
import { Worker } from 'node:worker_threads';
import { HZ, MIN_WINDOW } from '../src/config.js';
import { LEVELS } from '../src/levels.js';

const picks = process.argv.slice(2).map((a) => (/^\d+$/.test(a) ? Number(a) : LEVELS.findIndex((l) => l.name === a)));
await Promise.all(picks.map((i) => new Promise((done) => {
  const level = LEVELS[i];
  new Worker(new URL('./level-worker.js', import.meta.url), { workerData: i }).once('message', (r) => {
    const bad = [];
    if (!r.end || r.end.status !== 'won') bad.push('not finishable with the sample');
    if (r.starEnd?.got !== 7) bad.push('no run gets all 3 stars');
    r.stages.forEach((st, k) => { if (st.used > st.budget) bad.push(`stage ${k} sample uses ${st.used.toFixed(1)} of ${st.budget}`); });
    if (r.window < MIN_WINDOW) bad.push(`press window ${Math.round(r.window * 1000)} ms`);
    if (r.withoutThread) bad.push('finishable without thread');
    if (r.withoutPressing) bad.push('finishable without pressing');
    if (!r.daily) bad.push('fails as a daily');
    if (r.steady !== 6) bad.push(`${r.steady}/6 shaky sewings`);
    console.log(`${i} ${level.name}: ${bad.length ? 'FAIL ' + bad.join('; ') : 'ok'}  (${r.end ? (r.end.t / HZ).toFixed(1) + ' s, ' : ''}thread ${r.used.toFixed(1)}/${level.thread}, window ${Math.round(r.window * 1000)} ms)`);
    done();
  }).once('error', (e) => { console.log(`${i}: error ${e.message}`); done(); });
})));
