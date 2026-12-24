// Draws everything as cloth: woven patterns, felt cut-outs with soft shadows, stitches and yarn. No image files.
import { SIZE } from './config.js';
import { cellAt, tooSteep } from './physics.js';

export const THEMES = {
  meadow: { sky: '#86cfd9', far: '#62b9b4', near: '#43a077', body: '#b58a5e', trim: '#86c94f', hem: '#2c6b4c' },
  orchard: { sky: '#f4dfb6', far: '#e8bd7c', near: '#d3975a', body: '#83628a', trim: '#4fae9b', hem: '#5d3f63' },
  lace: { sky: '#c3d0ea', far: '#a2b4dc', near: '#8298cb', body: '#6d7199', trim: '#f0e9d8', hem: '#4b5482' },
  denim: { sky: '#22356a', far: '#38528f', near: '#5470aa', body: '#c4bcab', trim: '#62b26c', hem: '#16224a' },
};
const YARN = '#e2476c', GOLD = '#f6bd3a', INK = '#2b2540', DANGER = '#d8382f';
const LAPEL = '#7f2736';
const TEX = 64; // texture pixels per tile

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const shade = (hex, by) => `rgb(${rgb(hex).map((v) => Math.max(0, Math.min(255, Math.round(v + by))))})`;

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

function dice(seed) { // the same scenery every time
  let s = seed * 7919 + 13;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// A woven tile in one colour. weave: 'denim' (diagonal), 'linen' (over and under) or 'felt' (fluffy).
const bolts = new Map();
function fabric(hex, weave) {
  const id = hex + weave;
  if (bolts.has(id)) return bolts.get(id);
  const n = 256, c = canvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), base = rgb(hex), rnd = dice(5);
  let fibre = 0;
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    fibre = fibre * 0.6 + (rnd() - 0.5) * 0.4;
    let v = fibre * (weave === 'felt' ? 60 : 36);
    if (weave === 'denim') v += (x + y) % 8 < 4 ? 8 : -8;
    if (weave === 'linen') v += (((x >> 2) + (y >> 2)) & 1 ? 8 : -5) - (x % 4 === 0 || y % 4 === 0 ? 9 : 0);
    for (let k = 0; k < 3; k++) im.data[i + k] = base[k] + v;
    im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const p = g.createPattern(c, 'repeat');
  p.setTransform(new DOMMatrix().scale(1 / TEX));
  bolts.set(id, p);
  return p;
}

function shadow(g, unit, y = 0.1, blur = 0.22, alpha = 0.4) { // sizes in tiles; canvas shadows ignore the transform
  g.shadowColor = `rgba(20,14,40,${alpha})`; g.shadowBlur = blur * unit; g.shadowOffsetY = y * unit;
}
const noShadow = (g) => { g.shadowColor = 'transparent'; };

function line(g, color, width, ...pts) {
  g.strokeStyle = color; g.lineWidth = width; g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

// ---- the distance: sky, hills and trees, drawn once per level and size, a little soft like something far away
export function makeBackdrop(L, seed, w, h) {
  const t = THEMES[L.theme], k = 0.6, W = w * 1.25, H = h * 1.1, c = canvas(W * k, H * k), g = c.getContext('2d'), rnd = dice(seed + 3);
  const u = Math.max(26, Math.min(w, h) / 13); // one "tile" of scenery in screen pixels
  g.scale(k * u, k * u);
  const X = W / u, Y = H / u;
  g.fillStyle = fabric(t.sky, 'denim'); g.fillRect(0, 0, X, Y);

  const scallops = (y0, amp, color, down) => {
    const a = rnd() * 6, f = 0.25 + rnd() * 0.2, at = (x) => y0 + Math.sin(x * f + a) * amp + Math.sin(x * f * 2.3 + a) * amp * 0.35;
    const edge = (inset) => {
      g.beginPath(); g.moveTo(-1, at(-1) + inset);
      for (let x = -1; x < X + 1; x += 0.9) g.quadraticCurveTo(x + 0.45, (at(x) + at(x + 0.9)) / 2 + (down ? 0.8 : -0.8) + inset, x + 0.9, at(x + 0.9) + inset);
    };
    edge(0); g.lineTo(X + 1, down ? -1 : Y + 1); g.lineTo(-1, down ? -1 : Y + 1); g.closePath();
    shadow(g, k * u, down ? 0.12 : -0.08, 0.35, 0.35);
    g.fillStyle = fabric(color, 'denim'); g.fill(); noShadow(g);
    g.setLineDash([0.2, 0.16]); g.lineWidth = 0.05; g.strokeStyle = shade(color, 45);
    edge(down ? -0.28 : 0.28); g.stroke(); g.setLineDash([]);
    return at;
  };
  scallops(Y * 0.1, 0.5, t.far, true);
  const hill = scallops(Y * 0.36, 1.1, t.far, false);
  for (let x = rnd() * 3; x < X; x += 2.6 + rnd() * 4) { // felt trees: a dome with sewn ribs
    const s = 0.8 + rnd() * 0.7, y = hill(x) + 1.6, color = shade(t.near, -12);
    g.save(); g.translate(x, y); g.scale(s, s);
    g.beginPath(); g.moveTo(-1.1, 4); g.lineTo(-1.1, 0.6); g.bezierCurveTo(-1.2, -3.4, 1.2, -3.4, 1.1, 0.6); g.lineTo(1.1, 4); g.closePath();
    shadow(g, k * u * s, 0.1, 0.3, 0.35);
    g.fillStyle = fabric(t.near, 'felt'); g.fill(); noShadow(g);
    for (let r = -2; r <= 2; r++) line(g, color, 0.07, [r * 0.16, -2.1 + Math.abs(r) * 0.12], [r * 0.4, 0.5], [r * 0.42, 4]);
    g.restore();
  }
  scallops(Y * 0.47, 0.7, t.near, false);
  return c;
}

// ---- the level itself, drawn once; `u` is pixels per tile, with one tile of margin all round
export function makeStage(L, u) {
  const t = THEMES[L.theme], c = canvas((L.w + 2) * u, (L.h + 2) * u), g = c.getContext('2d'), solid = (x, y) => x >= 0 && x < L.w && cellAt(L, x, y) !== '.';
  g.scale(u, u); g.translate(1, 1); g.lineCap = 'round'; g.lineJoin = 'round';

  (L.hints || []).forEach(([x, y, word]) => {
    g.font = '900 1.15px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center';
    g.lineWidth = 0.34; g.strokeStyle = shade(t.sky, -70); g.strokeText(word, x, y);
    g.fillStyle = '#fff8e6'; g.fillText(word, x, y);
  });
  if (L.coat) drawCoat(g, u, L.goal);
  L.pins.forEach((p) => drawPin(g, u, p));

  const runs = (test) => { // neighbouring cells of a row joined into strips
    const out = [];
    for (let y = 0; y < L.h; y++) for (let x = 0, from = -1; x <= L.w; x++) {
      if (x < L.w && test(x, y)) { if (from < 0) from = x; } else if (from >= 0) { out.push([from, x, y]); from = -1; }
    }
    return out;
  };
  const body = new Path2D();
  runs(solid).forEach(([a, b, y]) => body.rect(a, y, b - a, y === L.h - 1 ? 2 : 1));
  shadow(g, u, 0.12, 0.35, 0.45);
  g.fillStyle = fabric(t.body, 'linen'); g.fill(body); noShadow(g);

  const thread = shade(t.body, 60), dark = shade(t.body, -35);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (solid(x, y)) {
    if (!solid(x - 1, y) && x) line(g, thread, 0.07, [x + 0.16, y + 0.3], [x + 0.16, y + 0.7]);
    if (!solid(x + 1, y) && x < L.w - 1) line(g, thread, 0.07, [x + 0.84, y + 0.3], [x + 0.84, y + 0.7]);
    if (!solid(x, y + 1) && y < L.h - 1) line(g, thread, 0.07, [x + 0.3, y + 0.84], [x + 0.7, y + 0.84]);
    if ((x * 7 + y * 13) % 23 === 0 && solid(x, y - 1) && solid(x + 1, y)) { // a darned spot here and there
      line(g, dark, 0.07, [x + 0.3, y + 0.35], [x + 0.6, y + 0.65]); line(g, dark, 0.07, [x + 0.6, y + 0.35], [x + 0.3, y + 0.65]);
    }
  }

  runs((x, y) => solid(x, y) && !solid(x, y - 1) && cellAt(L, x, y) === '#').forEach(([a, b, y]) => { // felt trim on every top
    const l = a - (a ? 0.1 : 1), r = b + (b < L.w ? 0.1 : 1), n = Math.round((r - l) / 0.55), s = (r - l) / n;
    g.beginPath(); g.moveTo(l, y); g.lineTo(r, y); g.lineTo(r, y + 0.26);
    for (let i = n; i > 0; i--) g.quadraticCurveTo(l + (i - 0.5) * s, y + 0.72, l + (i - 1) * s, y + 0.26);
    g.closePath(); shadow(g, u, 0.07, 0.14, 0.45);
    g.fillStyle = fabric(t.trim, 'felt'); g.fill(); noShadow(g);
    line(g, shade(t.trim, 32), 0.07, [l, y + 0.04], [r, y + 0.04]);
    for (let x = l + 0.2; x < r - 0.1; x += 0.36) line(g, shade(t.trim, -62), 0.06, [x, y + 0.03], [x + 0.03, y + 0.2]); // blanket stitch
  });

  runs((x, y) => cellAt(L, x, y) === '=').forEach(([a, b, y]) => { // elastic: a ribbed band
    shadow(g, u, 0.05, 0.15, 0.5); g.fillStyle = YARN;
    g.beginPath(); g.roundRect(a - 0.05, y - 0.06, b - a + 0.1, 0.62, 0.18); g.fill(); noShadow(g);
    for (let x = a + 0.12; x < b; x += 0.25) line(g, '#ffd3dc', 0.09, [x, y + 0.06], [x, y + 0.44]);
  });
  if (!L.coat) drawButtonhole(g, u, L.goal);
  return c;
}

function drawPin(g, u, { x, y, c }) {
  g.save(); g.translate(x + 0.5, y + 0.5); g.rotate({ '^': 0, '>': Math.PI / 2, v: Math.PI, '<': -Math.PI / 2 }[c]);
  shadow(g, u, 0.05, 0.12, 0.4);
  for (const [dx, lean, tall] of [[-0.2, -0.14, 0.72], [0.2, 0.14, 0.72], [0, 0, 0.92]]) {
    g.beginPath(); g.moveTo(dx - 0.09, 0.42); g.lineTo(dx + lean, 0.5 - tall); g.lineTo(dx + 0.09, 0.42); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 0.12; g.stroke(); g.fillStyle = '#f2f5fb'; g.fill();
  }
  g.fillStyle = fabric(DANGER, 'felt'); g.beginPath(); g.ellipse(0, 0.52, 0.46, 0.3, 0, Math.PI, 0); g.fill(); noShadow(g);
  g.restore();
}

function drawButtonhole(g, u, { x, y }) {
  g.save(); g.translate(x, y - 0.15);
  shadow(g, u, 0.08, 0.2, 0.45); g.fillStyle = fabric('#fff3d6', 'felt');
  g.beginPath(); g.arc(0, 0, 0.92, 0, 7); g.fill(); noShadow(g);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; line(g, YARN, 0.07, [Math.cos(a) * 0.7, Math.sin(a) * 0.7], [Math.cos(a) * 0.9, Math.sin(a) * 0.9]); }
  g.fillStyle = INK; g.beginPath(); g.roundRect(-0.14, -0.48, 0.28, 0.96, 0.14); g.fill();
  g.setLineDash([0.06, 0.1]); g.strokeStyle = GOLD; g.lineWidth = 0.13; g.beginPath(); g.roundRect(-0.23, -0.57, 0.46, 1.14, 0.22); g.stroke(); g.setLineDash([]);
  g.restore();
}

function drawCoat(g, u, { x, y }) { // home: a coat with one button missing
  const wool = '#b23a48';
  g.save(); g.translate(x, y + 0.5);
  const shape = (color, pts) => {
    g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath();
    shadow(g, u, 0.1, 0.3, 0.45); g.fillStyle = fabric(color, 'denim'); g.fill(); noShadow(g);
    g.setLineDash([0.16, 0.13]); g.strokeStyle = shade(color, 70); g.lineWidth = 0.05; g.stroke(); g.setLineDash([]);
  };
  shape(wool, [[-0.9, -4.6], [-1.6, -4.2], [-2.7, -1.5], [-2, -1.2], [-1.5, -2.4], [-1.7, 0.1], [1.7, 0.1], [1.5, -2.4], [2, -1.2], [2.7, -1.5], [1.6, -4.2], [0.9, -4.6]]);
  shape(LAPEL, [[-0.9, -4.6], [0, -3], [-0.7, -2.7], [-1.3, -4]]);
  shape(LAPEL, [[0.9, -4.6], [0, -3], [0.7, -2.7], [1.3, -4]]);
  line(g, shade(wool, -45), 0.07, [0, -3], [0, 0]);
  for (const by of [-2.35, -1.45]) drawButton(g, 0, by, 0.3, 0.4);
  line(g, GOLD, 0.07, [-0.16, -0.66], [0.16, -0.34]); line(g, GOLD, 0.07, [0.16, -0.66], [-0.16, -0.34]); // where it came off
  g.restore();
}


function drawButton(g, x, y, r, angle) {
  g.save(); g.translate(x, y);
  g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r * 1.12, 0, 7); g.fill();
  g.fillStyle = GOLD; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.strokeStyle = '#c98a1c'; g.lineWidth = r * 0.14; g.beginPath(); g.arc(0, 0, r * 0.7, 0, 7); g.stroke();
  g.strokeStyle = '#ffe9a8'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(0, 0, r * 0.86, 3.5, 5.1); g.stroke();
  g.rotate(angle); g.fillStyle = INK;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.arc(a * r * 0.24, b * r * 0.24, r * 0.13, 0, 7); g.fill(); }
  g.restore();
}

// Twisted yarn along points: a soft shadow, the strand, and light plies across it.
function yarn(g, pts, width, color = YARN) {
  const bits = [[]];
  pts.forEach((p, i) => { if (i && tooSteep(pts[i - 1], p)) bits.push([]); bits.at(-1).push(p); });
  g.setLineDash([0.05, 0.16]); line(g, color, width * 0.5, ...pts); g.setLineDash([]); // too steep: only loose dots
  for (const b of bits) if (b.length > 1) {
    line(g, 'rgba(20,14,40,.3)', width, ...b.map(([x, y]) => [x, y + 0.1]));
    line(g, '#97234a', width * 1.25, ...b);
    line(g, color, width, ...b);
    g.setLineDash([0.05, 0.13]); g.lineCap = 'butt'; line(g, '#ff9db2', width * 0.62, ...b); g.lineCap = 'round'; g.setLineDash([]);
  }
}

// ---- one frame
export function draw(g, view) {
  const { L, W, H, dpr, cam, backdrop, stage, stageUnit, lines, raw, chalk, hero, tail, lint, marks } = view, t = THEMES[L.theme];
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bw = W * 1.25, bh = H * 1.1, px = Math.max(0, Math.min(1, cam.x / L.w)), py = Math.max(0, Math.min(1, cam.y / L.h));
  g.drawImage(backdrop, -(bw - W) * px, -(bh - H) * py, bw, bh);

  g.translate(cam.sx, cam.sy); g.scale(cam.scale, cam.scale); g.translate(-cam.x, -cam.y);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const left = cam.x - cam.sx / cam.scale, right = left + W / cam.scale, top = cam.y - cam.sy / cam.scale, bottom = top + H / cam.scale;
  g.drawImage(stage, -1, -1, stage.width / stageUnit, stage.height / stageUnit);
  g.fillStyle = fabric(t.body, 'linen'); // the sides are walls of the same cloth
  if (left < 0) g.fillRect(left, top, -left, bottom - top);
  if (right > L.w) g.fillRect(L.w, top, right - L.w, bottom - top);
  g.setLineDash([0.4, 0.3]);
  for (const x of [-0.18, L.w + 0.18]) line(g, shade(t.body, 60), 0.07, [x, top], [x, bottom]);
  g.setLineDash([]);

  g.save(); g.translate(0, 0.1); // the yarn's upper edge is what you roll on
  if (chalk) { g.setLineDash([0.3, 0.3]); for (const l of chalk) line(g, 'rgba(255,255,255,.9)', 0.13, ...l); g.setLineDash([]); }
  for (const l of lines) yarn(g, l, 0.2);
  if (raw?.length > 1) yarn(g, raw, 0.2);
  g.restore();
  for (const [x, y] of marks) { line(g, '#fff3d6', 0.1, [x - 0.2, y - 0.2], [x + 0.2, y + 0.2]); line(g, '#fff3d6', 0.1, [x + 0.2, y - 0.2], [x - 0.2, y + 0.2]); }

  if (tail.length > 1) line(g, YARN, 0.1, ...tail);
  if (hero) {
    const lift = SIZE * (Math.hypot(1, hero.slope) - 1); // keeps the round button on top of a slope
    g.save(); g.translate(hero.x, hero.y + SIZE - lift); g.scale(1 + hero.squash, 1 - hero.squash);
    drawButton(g, 0, -0.42, 0.42, hero.angle); g.restore();
  }
  for (const p of lint) { g.globalAlpha = Math.min(1, p.life * 3); g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, 0.09, 0, 7); g.fill(); }
  g.globalAlpha = 1;

  const hem = L.h - 0.55, from = Math.floor(left) - 1; // a hem in front: whatever falls, falls behind it
  g.beginPath(); g.moveTo(from, bottom + 1); g.lineTo(from, hem);
  for (let x = from; x < right + 1; x++) g.quadraticCurveTo(x + 0.5, hem - 0.55, x + 1, hem);
  g.lineTo(right + 2, bottom + 1); g.closePath();
  g.fillStyle = fabric(t.hem, 'denim'); g.fill();
  g.setLineDash([0.22, 0.18]); line(g, shade(t.hem, 60), 0.06, [left, hem + 0.3], [right, hem + 0.3]); g.setLineDash([]);
}
