import test from 'node:test';
import assert from 'node:assert/strict';
import { HZ, SIZE } from '../src/config.js';
import { parse, newState, step, withThread } from '../src/physics.js';
import { sew } from '../src/thread.js';

const field = (...rows) => parse({ name: 'test', map: rows });
const gap = field('............G...', '................', '................', '.S..............', '#####......#####');
// Runs until `until` and returns the state; press(s) says whether the button is down.
function run(L, press, until, max = 5 * HZ) {
  const s = newState(L);
  while (s.status === 'run' && s.t < max && !until(s)) step(L, s, press(s));
  return s;
}
const height = (hold) => {
  let top = 99;
  run(gap, (s) => s.t >= 5 && s.t < 5 + hold * HZ, (s) => { top = Math.min(top, s.y); return s.t > 5 && s.ground && s.t > 20; });
  return gap.start.y - top;
};

test('holding jumps higher than tapping', () => {
  assert.ok(height(0.05) > 0.5 && height(0.05) < 1.6, `tap ${height(0.05)}`);
  assert.ok(height(0.5) > 2.7 && height(0.5) < 3.3, `hold ${height(0.5)}`);
});

test('a jump just after the edge still counts, a late one does not', () => {
  const edge = run(gap, () => false, (s) => !s.ground).t;
  const jumped = (late) => run(gap, (s) => s.t >= edge + late, (s) => s.vy < 0, edge + 40).vy < 0;
  assert.ok(jumped(6)); assert.ok(!jumped(16));
});

test('a press just before landing still jumps', () => {
  const press = (at) => (s) => (s.t >= 5 && s.t < 8) || s.t >= at;
  const landing = run(gap, press(1e9), (s) => s.t > 12 && s.ground).t;
  const again = (early) => run(gap, press(landing - early), (s) => s.t > landing + 3).vy < 0;
  assert.ok(again(8)); assert.ok(!again(20));
});

test('thread carries the button over a gap, uphill and down', () => {
  const L = withThread(gap, [sew(gap, [[4.6, 4], [8, 3], [11.4, 4]])]);
  const s = run(L, () => false, (s) => s.x > 13);
  assert.equal(s.status, 'run');
  assert.ok(Math.abs(s.y - (4 - SIZE)) < 0.01);
});

test('thread holds from above only, and not when it is too steep', () => {
  const under = withThread(gap, [[[1, 2], [9, 2]]]); // a line over the button's head
  assert.ok(run(under, (s) => s.t >= 5, (s) => s.y < 2 - SIZE).y < 2 - SIZE, 'jumps up through it');
  assert.ok(run(under, (s) => s.t >= 5, (s) => s.t > 20 && s.ground).y < 2, 'and lands on it');
  const steep = withThread(gap, [[[5, 4], [6, 1], [11, 4]]]);
  assert.equal(run(steep, () => false, () => false).status, 'dead');
});

test('a line drawn near a ledge is sewn onto it', () => {
  const pts = sew(gap, [[4.7, 3.4], [11.3, 4.6]]);
  assert.equal(pts[0][1], 4); assert.equal(pts.at(-1)[1], 4);
});
