import test from 'node:test';
import assert from 'node:assert/strict';
import { HZ, SIZE } from '../src/config.js';
import { parse, newState, step, withThread, EV } from '../src/physics.js';
import { sew } from '../src/thread.js';
import { LEVELS } from '../src/levels.js';
import { today, dailyIndex } from '../src/daily.js';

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

test('a steep thread carries the button onto the ledge it is sewn to', () => {
  const hill = field('............G...', '................', '................', '......##########', '......##########', '......##########', '.S....##########', '################');
  for (const x of [4.4, 3.6, 2.8]) { // slopes from about 1 to 2
    const s = run(withThread(hill, [sew(hill, [[x, 7], [6.1, 3]])]), () => false, (s) => s.x > 8);
    assert.equal(s.x > 8, x < 4, `from ${x}`);
  }
});

test('thread holds from above only, and not when it is too steep', () => {
  const under = withThread(gap, [[[1, 2], [9, 2]]]); // a line over the button's head
  assert.ok(run(under, (s) => s.t >= 5, (s) => s.y < 2 - SIZE).y < 2 - SIZE, 'jumps up through it');
  assert.ok(run(under, (s) => s.t >= 5, (s) => s.t > 20 && s.ground).y < 2, 'and lands on it');
  const steep = withThread(gap, [[[5, 4], [6, 1], [11, 4]]]);
  assert.equal(run(steep, () => false, () => false).status, 'dead');
});

test('thread drawn down from a peg hangs, swings the button and lets go when pressed', () => {
  const barn = field('......o.........', '................', '................', '............G...', '................', '.S..............', '#########.......');
  const line = sew(barn, [[6.9, 0.8], [7.2, 5.9]]); // drawn right down to the floor
  assert.equal(line.length, 2);
  assert.ok(line[1][1] < 6 - SIZE, 'leaves room for the button');
  const L = withThread(barn, [line]);
  let left = 99, right = 0;
  const s = run(L, () => false, (s) => { if (s.swing === 0) { left = Math.min(left, s.x); right = Math.max(right, s.x); } return false; });
  assert.equal(s.swing, 0, 'keeps hanging without a press');
  assert.ok(right > 9 && left < 4, `swings both ways, ${left} to ${right}`);
  const off = run(L, (s) => s.swing === 0 && s.angle > 0.6, (s) => s.cut === 1);
  assert.ok(off.push > 3 && off.vy < 0, 'flies on and up');
});

test('in pull levels a press on cloth does nothing and a longer thread throws higher', () => {
  const top = (to) => {
    const room = { ...gap, pull: true }, L = withThread(room, [sew(room, [[4.6, 4], [to, 4]])]);
    let best = 99;
    let held = 0; // hold for a full pull, letting go near the middle of the thread
    run(L, (s) => s.x > (4.6 + to) / 2 - 2.2 && held++ < 0.5 * HZ, (s) => { best = Math.min(best, s.y); return s.x > 12; });
    return best;
  };
  assert.ok(top(11.4) < top(7.5) - 0.8, `${top(11.4)} against ${top(7.5)}`);
  assert.equal(run({ ...gap, pull: true }, (s) => s.t >= 5, (s) => s.t > 15).y, gap.start.y);
});

test('in pull levels holding draws the thread down, letting go throws, and a full pull beats a tap', () => {
  const room = { ...gap, pull: true }, L = withThread(room, [sew(room, [[4.6, 4], [11.4, 4]])]);
  const throwOf = (hold) => {
    let t0 = 0, top = 99;
    const s = run(L, (s) => { if (!t0 && s.x > 6) t0 = s.t; return t0 && s.t < t0 + hold * HZ; }, (s) => { top = Math.min(top, s.y); return s.x > 12 || (t0 && s.t > t0 + 2 * HZ); });
    return { top, s };
  };
  const held = run(L, (s) => s.x > 6, (s) => s.x > 7.5);
  assert.ok(held.charge > 0.5 && held.ground, 'still rolling, thread drawn down');
  assert.ok(throwOf(0.5).top < throwOf(1 / HZ * 4).top - 1, 'a full pull goes much higher than a tap');
});

test('the daily level changes every day and goes through all of them', () => {
  const days = LEVELS.map((_, i) => dailyIndex(today(new Date(2027, 0, 1 + i, 9))));
  assert.equal(new Set(days).size, LEVELS.length);
});

test('a line drawn near a ledge is sewn onto it', () => {
  const pts = sew(gap, [[4.7, 3.4], [11.3, 4.6]]);
  assert.equal(pts[0][1], 4); assert.equal(pts.at(-1)[1], 4);
});

test('a needle stops at the first cloth in its way, even when the finger comes out the other side', async () => {
  const { clearPath } = await import('../src/thread.js');
  const wall = field('................', '........#.......', '........#.......', '.S......#....G..', '################');
  const [x, y] = clearPath(wall, [5, 2.5], [12, 2.5]);
  assert.ok(x < 8 && x > 7.95 && y === 2.5, `stopped at ${x}`);
  assert.deepEqual(clearPath(wall, [5, 0.5], [12, 0.5]), [12, 0.5], 'over the top is free');
});

test('every tune parses into real notes', async () => {
  const { SONGS } = await import('../src/sound.js');
  const { CHAPTERS } = await import('../src/levels.js');
  assert.equal(SONGS.length, CHAPTERS.length, 'one per chapter');
  for (const song of SONGS) for (const part of song.parsed) {
    assert.ok(part.voice, 'known voice');
    assert.ok(part.events.length && part.events.every((e) => Number.isFinite(e.midi) && e.midi > 30 && e.midi < 100 && e.end > e.at));
  }
});

test('a made daily is the same for everyone on a day, fair, and different the next day', async () => {
  const { dailyMade } = await import('../src/generate.js');
  const a = dailyMade(20800), b = dailyMade(20800), c = dailyMade(20801);
  assert.ok(a && c, 'made a level');
  assert.deepEqual(a.map, b.map);
  assert.notDeepEqual(a.map, c.map);
  assert.equal(a.map.join('').split('*').length - 1, 3, 'three stars');
});

test('a pocket sends the button out of its twin, still rolling the same way', () => {
  const L = field('..............G.', '..........1.....', '.........###....', '.S...1..........', '################');
  const s = run(L, () => false, (s) => s.ev & EV.POCKET);
  assert.ok(s.ev & EV.POCKET, 'went in');
  assert.ok(Math.abs(s.x - 10.5) < 0.01 && Math.abs(s.y - 1.5) < 0.01, 'came out of the other pocket');
  assert.equal(s.dir, 1);
  const later = run(L, () => false, (t) => t.t > s.t + 0.2 * HZ);
  assert.ok(later.ground && later.y < 2, 'landed on the ledge, not sent back');
});

test('zipped cloth is a wall until the zipper pull is touched', () => {
  const closed = run(field('.......z....', '.......z....', '.S.....z..G.', '############'), () => false, (s) => s.ev & EV.TURN);
  assert.ok(closed.ev & EV.TURN, 'turned back at the zipper');
  const open = run(field('.......z....', '.......z....', '.S..p..z..G.', '############'), () => false, () => false);
  assert.equal(open.status, 'won');
  assert.equal(open.zip, 1);
});

test('a spool stops the run once, and the run goes on from there', () => {
  const L = parse({ name: 'test', spools: [5], map: ['............', '............', '.S...@....G.', '############'] });
  const s = run(L, () => false, () => false);
  assert.equal(s.status, 'spool');
  assert.ok(s.ev & EV.SPOOL);
  s.status = 'run';
  while (s.status === 'run' && s.t < 5 * HZ) step(L, s, false);
  assert.equal(s.status, 'won', 'not stopped by the same spool again');
});
