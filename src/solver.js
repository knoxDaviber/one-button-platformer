// A bot that plays a level with the game's own step(). It answers two questions:
// can the level be finished, and how exact do the presses have to be?
import { HZ } from './config.js';
import { newState, step } from './physics.js';

const HOLD = 4;                     // ticks between decisions (1/30 s)
export const DECISION = HOLD / HZ;

// The state, rounded and packed into one number, so near-identical moments count as the same.
// grid: steps per tile. Coarse is fast and still gives real runs, but it may miss one.
const FLAGS = ['ground', 'down', 'rising', 'buf', 'coyote', 'grace', 'seg'];
function key(s, grid) {
  let k = Math.round(s.x * grid);
  k = k * 512 + Math.round(s.y * grid) + 100;
  k = k * 64 + Math.round(s.swing < 0 ? s.vy : s.spin * 8) + 30;
  k = k * 16 + Math.round(s.slope * 2) + 8;
  k = k * 2 + (s.dir > 0 ? 1 : 0);
  k = k * 8 + s.swing + 1;
  k = k * 8 + s.cut;
  k = k * 8 + s.got;
  k = k * 16 + Math.min(15, Math.round(s.push));
  for (const f of FLAGS) k = k * 2 + (s[f] ? 1 : 0);
  k = k * 16 + Math.round(s.charge * 15); // fine enough that a held pull never merges with a row of tiny taps
  const more = (s.pocket + 1) * 64 + s.zip * 32 + s.spools; // a number holds no more: the rest goes in a string
  return more ? `${k}:${more}` : k;
}

// One decision: HOLD ticks. At a spool the player sews and goes on from the same moment, so the bot just goes on
// (the test sews every stage's thread from the start; levels keep later thread out of reach before its spool).
export function advance(L, s, press) {
  for (let i = 0; i < HOLD && (s.status === 'run' || s.status === 'spool'); i++) { if (s.status === 'spool') s.status = 'run'; step(L, s, press); }
  if (s.status === 'spool') s.status = 'run';
}

// firstWin: stop at the first finish, for when only "can it be done" matters. Finishing needs every star in L.stars.
export function solve(L, firstWin = false, grid = 6) {
  const all = (1 << L.stars.length) - 1;
  const first = newState(L);
  const nodes = [{ s: first, up: -1, down: -1, from: -1, press: false, stay: 0 }];
  const seen = new Map([[key(first, grid), 0]]);
  let win = -1;
  // Breadth first, so the first finish is (nearly) the fastest one. Then keep going: the window needs the whole map.
  for (let n = 0; n < nodes.length && !(firstWin && win !== -1); n++) {
    if (nodes[n].s.status !== 'run') continue;
    for (const press of [false, true]) {
      const s = { ...nodes[n].s };
      advance(L, s, press);
      if (s.status === 'dead' || (s.status === 'won' && s.got !== all)) continue;
      const k = s.status === 'won' ? -nodes.length : key(s, grid);
      let to = seen.get(k);
      // Slow moments (the top of a swing, a slide) can round to the same number twice. They still move on.
      const stay = to === n ? nodes[n].stay + 1 : 0;
      if (to === undefined || (stay && stay < 12)) {
        to = nodes.length; seen.set(k, to);
        nodes.push({ s, up: -1, down: -1, from: n, press, stay });
        if (s.status === 'won' && win === -1) win = to;
      }
      nodes[n][press ? 'down' : 'up'] = to;
    }
  }
  const inputs = [];
  for (let n = win; n > 0; n = nodes[n].from) inputs.unshift(nodes[n].press);
  return { won: win !== -1, inputs, nodes };
}

// A run that finishes, or null. Tries the fast search first.
export function findRun(L) {
  const quick = solve(L, true, 3);
  const run = quick.won ? quick : solve(L, true);
  return run.won ? run.inputs : null;
}

// Plays recorded decisions from the start. This is the proof: no shortcuts, only step().
export function replay(L, inputs) {
  const s = newState(L);
  for (const press of inputs) advance(L, s, press);
  return s;
}

// The widest press window with which the level can still be finished, in seconds: a player who aims for the
// middle of every window may be off by half of it each time. States are rounded, so this is an estimate.
// Counting stops at 0.2 s: anything wider is easy.
export function pressWindow({ nodes }) {
  let best = 0;
  for (let k = 1; k <= 6; k++) {
    const ok = new Uint8Array(nodes.length);
    const good = (n) => n !== -1 && ok[n];
    for (let changed = true; changed;) {
      changed = false;
      for (let n = nodes.length - 1; n >= 0; n--) {
        if (ok[n]) continue;
        const { s, up, down } = nodes[n];
        let yes = s.status === 'won' || good(up) || (s.down && good(down));
        if (!yes && !s.down && good(down)) { // k decisions in a row where pressing works
          let m = n, i = 0;
          for (; i < k && m !== -1 && !nodes[m].s.down && good(nodes[m].down); i++) m = nodes[m].up;
          yes = i === k;
        }
        if (yes) { ok[n] = 1; changed = true; }
      }
    }
    if (!ok[0]) break;
    best = k;
  }
  return best * DECISION;
}
