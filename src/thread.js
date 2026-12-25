// Turns a finger's wobbly line into a sewn one.
import { THREAD as T, SIZE } from './config.js';
import { cellAt, tooSteep } from './physics.js';

export function lengthOf(pts) {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) sum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return sum;
}

export const inCloth = (L, [x, y]) => cellAt(L, Math.floor(x), Math.floor(y)) !== '.';

// How far a needle gets from `from` (outside cloth) toward `to`: right up to the first cloth in the way, never through it.
export function clearPath(L, from, to) {
  const at = (k) => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
  const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.05);
  for (let i = 1; i <= n; i++) {
    if (!inCloth(L, at(i / n))) continue;
    let free = (i - 1) / n, hit = i / n;
    for (let j = 0; j < 8; j++) { const mid = (free + hit) / 2; if (inCloth(L, at(mid))) hit = mid; else free = mid; }
    return at(free);
  }
  return to;
}

// raw: points in tiles. Gives back an evenly spaced, smoothed line with its ends sewn to nearby pegs or cloth.
// With one end on a peg and the other in the air, or too steep to roll on, it hangs: two points, straight down.
// snap: how near an end must be, in tiles. A finger gets more than a mouse.
export function sew(L, raw, snap = T.snap) {
  const n = Math.max(2, Math.ceil(lengthOf(raw) / T.stitch));
  let pts = Array.from({ length: n + 1 }, (_, i) => along(raw, (i / n) * lengthOf(raw)));
  for (let pass = 0; pass < 2; pass++)
    pts = pts.map((p, i) => (i && i < n ? [0, 1].map((k) => (pts[i - 1][k] + 2 * p[k] + pts[i + 1][k]) / 4) : p));
  const ends = [0, n].map((i) => {
    const peg = L.pegs.find((p) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) < snap);
    return { i, peg, to: peg || nearestTop(L, pts[i], snap) };
  });
  const pegged = ends.findIndex((e) => e.peg), free = 1 - pegged;
  if (pegged >= 0 && !ends[free].peg && (!ends[free].to || tooSteep(pts[0], pts[n]))) {
    const [x, y] = ends[pegged].peg, end = pts[ends[free].i];
    let floor = Math.ceil(y); // the button must fit between the thread's end and the cloth below
    while (floor < L.h && !inCloth(L, [x - SIZE, floor]) && !inCloth(L, [x + SIZE, floor])) floor++;
    return [[x, y], [x, Math.min(floor - SIZE - 0.05, y + Math.max(1, Math.hypot(end[0] - x, end[1] - y)))]];
  }
  for (const { i: end, to } of ends) {
    if (!to) continue;
    const by = [to[0] - pts[end][0], to[1] - pts[end][1]];
    const fade = Math.min(n, Math.ceil(2 / T.stitch)); // the pull dies out over two tiles
    pts = pts.map((p, i) => {
      const pull = Math.max(0, 1 - Math.abs(i - end) / fade);
      return [p[0] + by[0] * pull, p[1] + by[1] * pull];
    });
  }
  return pts;
}

function along(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const part = lengthOf([pts[i - 1], pts[i]]);
    if (d <= part && part > 0) return [0, 1].map((k) => pts[i - 1][k] + (pts[i][k] - pts[i - 1][k]) * (d / part));
    d -= part;
  }
  return [...pts.at(-1)];
}

function nearestTop(L, [x, y], snap) {
  let best = null, dist = snap;
  for (let cy = Math.max(0, Math.floor(y - snap)); cy <= Math.min(L.h - 1, Math.floor(y + snap)); cy++)
    for (let cx = Math.max(0, Math.floor(x - snap)); cx <= Math.min(L.w - 1, Math.floor(x + snap)); cx++) {
      if (cellAt(L, cx, cy) === '.' || cellAt(L, cx, cy - 1) !== '.') continue;
      const px = Math.max(cx, Math.min(cx + 1, x)), d = Math.hypot(px - x, cy - y);
      if (d < dist) { dist = d; best = [px, cy]; }
    }
  return best;
}
