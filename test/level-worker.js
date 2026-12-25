// Checks one level in its own thread, so all levels run side by side.
import { parentPort, workerData } from 'node:worker_threads';
import { HZ } from '../src/config.js';
import { LEVELS } from '../src/levels.js';
import { parse, newState, step, withThread } from '../src/physics.js';
import { sew, lengthOf } from '../src/thread.js';
import { dailyLevel } from '../src/daily.js';
import { solve, findRun, replay, pressWindow } from '../src/solver.js';

const level = parse(LEVELS[workerData]);
const bare = { ...level, stars: [] }; // sequins are extra: only the first check needs them
const lines = level.sample.map((raw) => sew(level, raw));
const starRun = findRun(withThread(level, lines));

const L = withThread(bare, lines), map = solve(L);

const idle = newState(L);
while (idle.status === 'run' && idle.t < 60 * HZ) step(L, idle, false);

// The same sewing by an unsteady hand: every corner up to 0.35 tiles off, always the same six wobbles.
let seed = 7;
const wobble = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.7;
let steady = 0;
for (let i = 0; i < 6; i++) {
  const shaky = level.sample.map((raw) => sew(level, raw.map(([x, y]) => [x + wobble(), y + wobble()])));
  if (findRun(withThread(bare, shaky))) steady++;
}

const flipped = parse(dailyLevel(workerData)), flippedLines = flipped.sample.map((raw) => sew(flipped, raw));
const length = (all) => all.reduce((sum, l) => sum + lengthOf(l), 0);

parentPort.postMessage({
  daily: length(flippedLines) <= flipped.thread && Boolean(findRun(withThread(flipped, flippedLines))),
  stars: level.stars.length,
  end: map.won ? replay(L, map.inputs) : null,
  starEnd: starRun ? replay(withThread(level, lines), starRun) : null,
  window: map.won ? pressWindow(map) : 0,
  used: length(lines),
  withoutThread: solve(bare, true).won,
  withoutPressing: idle.status === 'won',
  steady,
});
