// One challenge a day, the same for everyone: a known level flipped left to right, with little thread to spare.
// It counts only with all three sequins. The level test proves every one of them possible.
import { LEVELS } from './levels.js';
import { parse } from './physics.js';
import { sew, lengthOf } from './thread.js';

export const today = (now = new Date()) => Math.floor((now - now.getTimezoneOffset() * 60000) / 86400000);

export function dailyLevel(i) {
  const level = LEVELS[i], w = level.map[0].length, plain = parse(level);
  const used = level.sample.reduce((sum, raw) => sum + lengthOf(sew(plain, raw)), 0);
  return {
    ...level,
    daily: true, chalk: false, hints: undefined, facing: -1,
    thread: Math.ceil(used * 1.06 * 10) / 10,
    sample: level.sample.map((raw) => raw.map(([x, y]) => [w - x, y])),
    map: level.map.map((row) => [...row].reverse().map((c) => ({ '<': '>', '>': '<' })[c] || c).join('')),
  };
}

// Steps of 7 (or 11, 13 if the number of levels is a multiple of 7) visit every level once before one comes back.
const STEP = [7, 11, 13].find((k) => LEVELS.length % k);
export const dailyIndex = (day) => (day * STEP) % LEVELS.length;
