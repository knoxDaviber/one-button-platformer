// Made dailies: a level built from a seed out of small pieces, each with a way to sew it. It is only kept if the bot,
// with the game's own step(), finishes it with the sewing the pieces came with, and can't without thread or pressing.
// The stars go where that run flies, so the run that proves it also collects them.
import { HZ, MIN_WINDOW } from './config.js';
import { parse, withThread, newState, step } from './physics.js';
import { sew, lengthOf } from './thread.js';
import { solve, replay, pressWindow, findRun, DECISION } from './solver.js';

const W = 28, H = 16;
export const KINDS = ['jump', 'swing', 'pull', 'mixed'];
const THEME = { jump: 'meadow', swing: 'barn', pull: 'music', mixed: 'attic' };
const NAME = { jump: 'Hop along', swing: 'Swing by', pull: 'Pluck and fly', mixed: 'Odds and ends' };

function dice(seed) { // mulberry32: the same numbers for everyone on the same day
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The pieces. Each gets the course so far and adds columns. `top` is the row of the ground's surface.
const PIECES = {
  gap(c) { // a pit too wide to jump, bridged by thread, maybe to a higher or lower bank
    const n = c.int(5, 8), from = c.x, top = c.top, to = c.clampTop(top + c.int(-2, 2));
    c.skip(n); c.top = to; c.ground(c.int(2, 3));
    c.thread([[from - 0.6, top], [from + n + 0.6, to]]);
  },
  pin(c) { // a pin to jump over
    c.ground(2); c.put(c.x, c.top - 1, '^'); c.ground(c.int(2, 3));
    c.jumps = true;
  },
  wall(c) { // a block one or two high, jumped onto or over
    const tall = c.int(1, 2), wide = c.int(2, 3);
    c.ground(2);
    for (let i = 0; i < wide; i++) { c.ground(1); for (let k = 1; k <= tall; k++) c.put(c.x - 1, c.top - k, '#'); }
    c.ground(2);
    c.jumps = true;
  },
  step(c) { // a ledge one higher, or a drop
    c.ground(1); c.top = c.clampTop(c.top + (c.rnd() < 0.5 ? -1 : c.int(1, 3))); c.ground(c.int(2, 3));
    c.jumps = true;
  },
  peg(c) { // a wide pit with a peg over it: hang a thread, swing, snip
    const n = c.int(7, 9), from = c.x, top = c.top, px = from + c.int(1, 2), py = Math.max(1, top - c.int(4, 6));
    c.skip(n); c.put(px, py, 'o'); c.top = c.clampTop(top + c.int(-1, 1)); c.ground(c.int(2, 3));
    c.thread([[px + 0.5, py + 0.5], [px + 0.5, top + 0.4 + c.rnd() * 0.6]]);
  },
  climb(c) { // pull levels: a pit with a high bank: roll onto the thread, draw it down, let go
    const n = c.int(5, 8), from = c.x, top = c.top, to = c.clampTop(top - c.int(3, 5), true);
    c.skip(n); c.top = to; c.ground(c.int(2, 3));
    c.thread([[from - 0.6, top], [from + n - 0.05, top - 0.2]]);
  },
};
// Every kind needs its own trick at least once: one of each group.
const NEEDS = { jump: [['gap'], ['pin', 'wall', 'step']], swing: [['peg']], pull: [['climb']], mixed: [['climb'], ['pin', 'wall', 'step', 'peg']] };
const MENU = {
  jump: ['gap', 'gap', 'pin', 'wall', 'step'],
  swing: ['peg', 'peg', 'gap', 'pin', 'wall'],
  pull: ['climb', 'climb', 'gap'],
  mixed: ['climb', 'climb', 'gap', 'pin', 'wall', 'peg'],
};

// One try at a level from a seed. Gives the level (not yet proven) or null.
export function build(seed, kind) {
  const rnd = dice(seed), grid = Array.from({ length: H }, () => Array(W).fill('.')), lines = [];
  const c = {
    x: 0, top: 9 + Math.floor(rnd() * 4), rnd, jumps: false,
    int: (a, b) => a + Math.floor(rnd() * (b - a + 1)),
    clampTop: (t, high) => Math.max(high ? 4 : 6, Math.min(13, t)),
    put: (x, y, ch) => { if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = ch; },
    ground(n) { for (let i = 0; i < n && this.x < W; i++, this.x++) for (let y = this.top; y < H; y++) grid[y][this.x] = '#'; },
    skip(n) { this.x += n; },
    thread: (raw) => lines.push(raw),
  };
  c.ground(3); grid[c.top - 1][1] = 'S';
  let last = '', pieces = 0; const used = new Set();
  while (c.x < W - 7) {
    const menu = MENU[kind], name = menu[Math.floor(rnd() * menu.length)];
    if (name === last && name !== 'gap') continue; // two of the same in a row is dull
    PIECES[name](c); last = name; pieces++; used.add(name);
  }
  if (c.x > W - 3) return null;
  c.ground(W - c.x); grid[c.top - 1][W - 2] = 'G';
  if (pieces < 2 || !lines.length || !NEEDS[kind].every((group) => group.some((p) => used.has(p)))) return null;
  const map = grid.map((r) => r.join(''));
  return {
    name: NAME[kind], chapter: kind === 'swing' ? 1 : kind === 'pull' ? 2 : kind === 'mixed' ? 3 : 0, theme: THEME[kind],
    pull: kind === 'pull' || kind === 'mixed' || undefined, jump: kind === 'mixed' || undefined,
    thread: 0, sample: lines, map,
  };
}

// Is it a fair level? Returns the finished level with stars and thread, or null.
export function prove(level, steadyNeeded = 5) {
  const bare = parse(level), lines = level.sample.map((raw) => sew(bare, raw));
  if (lines.some((l, i) => level.sample[i].length && l.length < 2)) return null;
  const L = withThread(bare, lines), map = solve(L);
  if (!map.won) return null;
  if (pressWindow(map) < MIN_WINDOW) return null;
  if (solve(bare, true).won) return null; // finishable without thread
  const idle = newState(L);
  while (idle.status === 'run' && idle.t < 60 * HZ) step(L, idle, false);
  if (idle.status === 'won') return null;
  // the same sewing by a shaky hand still has to work
  const wob = dice(level.map.join('').length * 31 + 7);
  let steady = 0;
  for (let i = 0; i < 6; i++) {
    const shaky = level.sample.map((raw) => sew(bare, raw.map(([x, y]) => [x + (wob() - 0.5) * 0.7, y + (wob() - 0.5) * 0.7])));
    if (findRun(withThread(bare, shaky))) steady++;
  }
  if (steady < steadyNeeded) return null;
  // stars along the winning run: three moments spread over it, highest off the ground where there is a choice
  const path = [], s = newState(L);
  for (const press of map.inputs) for (let i = 0; i < DECISION * HZ && s.status === 'run'; i++) { step(L, s, press); path.push([s.x, s.y, s.ground]); }
  const stars = [0.3, 0.55, 0.8].map((f) => {
    const around = path.slice(Math.floor(path.length * (f - 0.08)), Math.floor(path.length * (f + 0.08)));
    const air = around.filter((p) => !p[2]), pick = (air.length ? air : around).reduce((a, b) => (b[1] < a[1] ? b : a));
    return [Math.round(pick[0] - 0.5), Math.round(pick[1] - 0.5)];
  });
  const map2 = level.map.map((r) => [...r]);
  for (const [x, y] of stars) { if (map2[y]?.[x] !== '.') return null; map2[y][x] = '*'; }
  const done = { ...level, map: map2.map((r) => r.join('')) }, Ls = withThread(parse(done), lines);
  const run = replay(Ls, map.inputs);
  if (run.status !== 'won' || run.got !== 7) return null; // the run that proves it collects them too
  const used = lines.reduce((sum, l) => sum + lengthOf(l), 0);
  return { ...done, thread: Math.ceil(used * 1.06 * 10) / 10 };
}

// The made level for a day, the same for everyone. Tries seeds until one is fair.
export function dailyMade(day, tries = 60) {
  const kind = KINDS[day % KINDS.length];
  for (let k = 0; k < tries; k++) {
    const level = build(day * 1009 + k * 7919, kind);
    const good = level && prove(level);
    if (good) return { ...good, seed: k };
  }
  return null;
}
