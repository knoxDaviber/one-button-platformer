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
while ((idle.status === 'run' || idle.status === 'spool') && idle.t < 60 * HZ) { idle.status = 'run'; step(L, idle, false); }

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
function stageUse(level, lines) { // stages: how many sample lines belong to the start and to each spool
  const counts = level.stages || [lines.length], budgets = [level.thread, ...(level.spools || [])];
  let from = 0;
  return counts.map((n, i) => { const part = lines.slice(from, from += n); return { used: length(part), budget: budgets[i] }; });
}

parentPort.postMessage({
  daily: stageUse(flipped, flippedLines).every((st) => st.used <= st.budget + 1e-9) && Boolean(findRun(withThread(flipped, flippedLines))),
  stars: level.stars.length,
  end: map.won ? replay(L, map.inputs) : null,
  starEnd: starRun ? replay(withThread(level, lines), starRun) : null,
  window: map.won ? pressWindow(map) : 0,
  used: length(lines),
  stages: stageUse(level, lines), // thread each stage's sample takes, against what it gets
  withoutThread: solve(bare, true).won,
  withoutPressing: idle.status === 'won',
  steady,
});
