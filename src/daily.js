// One challenge a day, the same for everyone: a known level flipped left to right, with little thread to spare.
// It counts only with all three sequins. The level test proves every one of them possible.
import { LEVELS } from './levels.js';
import { parse } from './physics.js';
import { sew, lengthOf } from './thread.js';

export const today = (now = new Date()) => Math.floor((now - now.getTimezoneOffset() * 60000) / 86400000);

export function dailyLevel(i) {
  const level = LEVELS[i], w = level.map[0].length, plain = parse(level);
  const lengths = level.sample.map((raw) => lengthOf(sew(plain, raw))), tight = (n) => Math.ceil(n * 1.06 * 10) / 10;
  let from = 0; // with spools, every stretch gets just a little more than its sample takes
  const stages = (level.stages || [lengths.length]).map((n) => lengths.slice(from, from += n).reduce((a, b) => a + b, 0));
  return {
    ...level,
    daily: true, chalk: false, hints: undefined, facing: -1,
    thread: tight(stages[0]), spools: level.spools && stages.slice(1).map(tight),
    sample: level.sample.map((raw) => raw.map(([x, y]) => [w - x, y])),
    map: level.map.map((row) => [...row].reverse().map((c) => ({ '<': '>', '>': '<' })[c] || c).join('')),
  };
}

// Steps of 7 (or 11, 13 if the number of levels is a multiple of 7) visit every level once before one comes back.
const STEP = [7, 11, 13].find((k) => LEVELS.length % k);
export const dailyIndex = (day) => (day * STEP) % LEVELS.length;
