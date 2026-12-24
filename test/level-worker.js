// Checks one level in its own thread, so all levels run side by side.
import { parentPort, workerData } from 'node:worker_threads';
import { HZ } from '../src/config.js';
import { LEVELS } from '../src/levels.js';
import { parse, newState, step, withThread } from '../src/physics.js';
import { sew, lengthOf } from '../src/thread.js';
import { solve, replay, pressWindow } from './solver.js';

const bare = parse(LEVELS[workerData]);
const lines = bare.sample.map((raw) => sew(bare, raw));
const L = withThread(bare, lines);
const run = solve(L);

const idle = newState(L);
while (idle.status === 'run' && idle.t < 60 * HZ) step(L, idle, false);

// The same sewing by an unsteady hand: every corner up to 0.35 tiles off, always the same six wobbles.
let seed = 7;
const wobble = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.7;
let steady = 0;
for (let i = 0; i < 6; i++) {
  const shaky = bare.sample.map((raw) => sew(bare, raw.map(([x, y]) => [x + wobble(), y + wobble()])));
  if (solve(withThread(bare, shaky), true).won) steady++;
}

parentPort.postMessage({
  end: run.won ? replay(L, run.inputs) : null,
  window: run.won ? pressWindow(run) : 0,
  used: lines.reduce((sum, l) => sum + lengthOf(l), 0),
  withoutThread: solve(bare, true).won,
  withoutPressing: idle.status === 'won',
  steady,
});
