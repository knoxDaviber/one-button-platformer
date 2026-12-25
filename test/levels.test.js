import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { HZ, MIN_WINDOW } from '../src/config.js';
import { LEVELS } from '../src/levels.js';

const check = (i) => new Promise((done, fail) => {
  new Worker(new URL('./level-worker.js', import.meta.url), { workerData: i }).once('message', done).once('error', fail);
});

test('levels', { concurrency: 3 }, async (t) => {
  await Promise.all(LEVELS.map((level, i) => t.test(level.name, async (t) => {
    const r = await check(i);
    assert.ok(r.end, 'the bot found no way to finish with the sample sewing');
    assert.equal(r.end.status, 'won', 'the recorded presses must finish the level when played again');
    assert.equal(r.stars, 3, 'needs three sequins');
    assert.equal(r.starEnd?.got, 7, 'no run with the sample sewing collects all three sequins');
    r.stages.forEach((st, k) => assert.ok(st.used <= st.budget, `stage ${k}: the sample sewing needs ${st.used.toFixed(1)} of ${st.budget} thread`));
    assert.ok(r.window >= MIN_WINDOW, `a press must land within ${Math.round(r.window * 1000)} ms`);
    assert.equal(r.withoutThread, false, 'finishable without sewing');
    assert.equal(r.withoutPressing, false, 'finishable without pressing');
    assert.ok(r.daily, 'as a daily challenge it cannot be done');
    assert.equal(r.steady, 6, `only ${r.steady} of 6 shaky sewings worked`);
    t.diagnostic(`${(r.end.t / HZ).toFixed(1)} s, tightest press ${r.window > 0.19 ? '200 ms or more' : `about ${Math.round(r.window * 1000)} ms`}, thread ${r.used.toFixed(1)} of ${level.thread}`);
  })));
});
