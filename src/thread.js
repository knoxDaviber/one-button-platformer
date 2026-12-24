// Turns a finger's wobbly line into a sewn one.
import { THREAD as T } from './config.js';
import { cellAt } from './physics.js';

export function lengthOf(pts) {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) sum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return sum;
}

export const inCloth = (L, [x, y]) => cellAt(L, Math.floor(x), Math.floor(y)) !== '.';

// raw: points in tiles. Gives back an evenly spaced, smoothed line with its ends sewn to nearby cloth.
export function sew(L, raw) {
  const n = Math.max(2, Math.ceil(lengthOf(raw) / T.stitch));
  let pts = Array.from({ length: n + 1 }, (_, i) => along(raw, (i / n) * lengthOf(raw)));
  for (let pass = 0; pass < 2; pass++)
    pts = pts.map((p, i) => (i && i < n ? [0, 1].map((k) => (pts[i - 1][k] + 2 * p[k] + pts[i + 1][k]) / 4) : p));
  for (const end of [0, n]) {
    const to = nearestTop(L, pts[end]);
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

function nearestTop(L, [x, y]) {
  let best = null, dist = T.snap;
  for (let cy = Math.max(0, Math.floor(y - T.snap)); cy <= Math.min(L.h - 1, Math.floor(y + T.snap)); cy++)
    for (let cx = Math.max(0, Math.floor(x - T.snap)); cx <= Math.min(L.w - 1, Math.floor(x + T.snap)); cx++) {
      if (cellAt(L, cx, cy) === '.' || cellAt(L, cx, cy - 1) !== '.') continue;
      const px = Math.max(cx, Math.min(cx + 1, x)), d = Math.hypot(px - x, cy - y);
      if (d < dist) { dist = d; best = [px, cy]; }
    }
  return best;
}
