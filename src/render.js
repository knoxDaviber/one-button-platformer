// Draws everything as cloth: woven patterns, felt cut-outs with soft shadows, stitches and yarn. No image files.
import { SIZE } from './config.js';
import { cellAt, tooSteep, hangs } from './physics.js';

export const THEMES = {
  meadow: { sky: '#86cfd9', far: '#62b9b4', near: '#43a077', body: '#b58a5e', trim: '#86c94f', hem: '#2c6b4c' },
  orchard: { sky: '#f4dfb6', far: '#e8bd7c', near: '#d3975a', body: '#83628a', trim: '#4fae9b', hem: '#5d3f63' },
  lace: { sky: '#c3d0ea', far: '#a2b4dc', near: '#8298cb', body: '#6d7199', trim: '#f0e9d8', hem: '#4b5482' },
  denim: { sky: '#22356a', far: '#38528f', near: '#5470aa', body: '#c4bcab', trim: '#62b26c', hem: '#16224a' },
  barn: { sky: '#c08a55', far: '#8f5b36', near: '#e6bf5f', body: '#7d4b3c', trim: '#f2d16b', hem: '#43281f', weave: 'corduroy', scene: 'barn', pane: '#8fd0dc', edge: 'straw' },
  night: { sky: '#55507f', far: '#3b3761', near: '#a98f5c', body: '#6a4a63', trim: '#e2bf69', hem: '#241f40', weave: 'corduroy', scene: 'barn', pane: '#1f2f63', edge: 'straw' },
  attic: { sky: '#7d6892', far: '#5f4c78', near: '#b98d5f', body: '#4f6d8f', trim: '#f0c86a', hem: '#2e2442', weave: 'corduroy' },
  garden: { sky: '#f3a983', far: '#d77a6e', near: '#6f9a5c', body: '#7a5640', trim: '#b5dc72', hem: '#3b2a22' },
  wardrobe: { sky: '#2b3d63', far: '#3e5788', near: '#7288bb', body: '#c9a37b', trim: '#ef8fa8', hem: '#1a2440', weave: 'denim' },
  pocket: { sky: '#d8c9a8', far: '#b9a77f', near: '#8ca07a', body: '#4f6b4a', trim: '#f2c14e', hem: '#2c3a2a', weave: 'corduroy' }, // an olive tweed coat: not the wardrobe's blue denim
  quilt: { sky: '#f2d7c9', far: '#e6b8a2', near: '#c98b8b', body: '#6f8f72', trim: '#f4e1a1', hem: '#4a3b3b' },
  music: { sky: '#6b2f5c', far: '#93406f', near: '#4a2147', body: '#2f7376', trim: '#e9bd55', hem: '#2a1330', weave: 'corduroy', scene: 'stage' },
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

// A woven tile in one colour. weave: 'denim' (diagonal), 'linen' (over and under), 'corduroy' (ribs) or 'felt' (fluffy).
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
    if (weave === 'corduroy') v += Math.sin((x / 16) * Math.PI * 2) * 13;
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
// Painted small, so it looks soft and far away, then grown once to its full size in device pixels: drawing it is a copy.
export function makeBackdrop(L, seed, w, h, dpr = 1) {
  const soft = paintBackdrop(L, seed, w, h), c = canvas(w * 1.25 * dpr, h * 1.1 * dpr), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(soft, 0, 0, c.width, c.height);
  return c;
}

function paintBackdrop(L, seed, w, h) {
  const t = THEMES[L.theme], k = 0.6, W = w * 1.25, H = h * 1.1, c = canvas(W * k, H * k), g = c.getContext('2d'), rnd = dice(seed + 3);
  const u = Math.max(26, Math.min(w, h) / 13); // one "tile" of scenery in screen pixels
  g.scale(k * u, k * u);
  const X = W / u, Y = H / u;
  g.lineCap = 'round';
  if (t.scene === 'barn') barnWall(g, t, X, Y, k * u, rnd);
  else if (t.scene === 'stage') stageCurtain(g, t, X, Y, rnd);
  else { g.fillStyle = fabric(t.sky, 'denim'); g.fillRect(0, 0, X, Y); }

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
  if (t.scene === 'barn') { // heaps of hay
    for (const [y, by] of [[0.62, -18], [0.74, 0]]) {
      const top = scallops(Y * y, 0.6, shadeHex(t.near, by), false);
      for (let i = 0; i < X * 14; i++) { const x = rnd() * X, d = rnd() * rnd() * 2.4, a = rnd() * 3; line(g, shade(t.near, by + (rnd() - 0.4) * 70), 0.05, [x, top(x) - 0.3 + d], [x + Math.cos(a) * 0.4, top(x) - 0.3 + d - Math.sin(a) * 0.3]); }
    }
    return c;
  }
  scallops(Y * 0.1, 0.5, t.far, true);
  if (t.scene === 'stage') return c;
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

function barnWall(g, t, X, Y, unit, rnd) {
  for (let x = 0; x < X; x += 1.7) { // boards of cord, sewn side by side
    g.fillStyle = fabric(t.sky, 'corduroy'); g.fillRect(x, 0, 1.72, Y);
    g.fillStyle = `rgba(30,12,20,${rnd() * 0.16})`; g.fillRect(x, 0, 1.72, Y);
    line(g, 'rgba(30,12,20,.45)', 0.07, [x, 0], [x, Y]);
    g.setLineDash([0.16, 0.2]); line(g, shade(t.sky, 45), 0.05, [x + 0.14, 0], [x + 0.14, Y]); g.setLineDash([]);
  }
  const wx = X * (0.6 + rnd() * 0.12), wy = Y * 0.2; // the hay door, open to the sky
  const door = new Path2D(); door.arc(wx, wy, 1.9, Math.PI, 0); door.lineTo(wx + 1.9, wy + 1.9); door.lineTo(wx - 1.9, wy + 1.9); door.closePath();
  g.save(); g.fillStyle = fabric(t.pane, 'denim'); g.fill(door); g.clip(door);
  shadow(g, unit, 0.04, 0.3, 0.3); g.fillStyle = fabric('#fff3cf', 'felt'); g.beginPath(); g.arc(wx + 0.6, wy - 0.5, 0.62, 0, 7); g.fill(); noShadow(g);
  g.restore();
  shadow(g, unit, 0.08, 0.25, 0.5);
  g.strokeStyle = fabric(t.far, 'felt'); g.lineWidth = 0.4; g.stroke(door); line(g, g.strokeStyle, 0.24, [wx, wy - 1.8], [wx, wy + 1.8]); line(g, g.strokeStyle, 0.24, [wx - 1.8, wy + 0.2], [wx + 1.8, wy + 0.2]);
  g.lineCap = 'butt';
  for (const y of [Y * 0.06, Y * 0.46]) line(g, fabric(t.far, 'felt'), 0.75, [-1, y], [X + 1, y]); // beams
  line(g, fabric(t.far, 'felt'), 0.55, [X * -0.02, Y * 0.46], [X * 0.2, Y * 0.06]);
  noShadow(g); g.setLineDash([0.2, 0.16]);
  for (const y of [Y * 0.06, Y * 0.46]) for (const d of [-0.24, 0.24]) line(g, shade(t.far, 55), 0.05, [0, y + d], [X, y + d]);
  g.setLineDash([]); g.lineCap = 'round';
  const lx = X * 0.27, ly = Y * 0.27, glow = g.createRadialGradient(lx, ly, 0.1, lx, ly, 3.6); // a lantern on a thread
  glow.addColorStop(0, 'rgba(255,214,120,.75)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = glow; g.fillRect(lx - 4, ly - 4, 8, 8);
  line(g, INK, 0.07, [lx, Y * 0.06], [lx, ly - 0.7]);
  g.fillStyle = fabric('#ffd77a', 'felt'); g.beginPath(); g.roundRect(lx - 0.4, ly - 0.5, 0.8, 1, 0.25); g.fill();
  line(g, INK, 0.16, [lx - 0.42, ly - 0.55], [lx + 0.42, ly - 0.55]); line(g, INK, 0.16, [lx - 0.42, ly + 0.52], [lx + 0.42, ly + 0.52]);
}

function stageCurtain(g, t, X, Y, rnd) {
  g.fillStyle = fabric(t.sky, 'felt'); g.fillRect(0, 0, X, Y);
  for (let x = 0; x < X; x += 1.5) { // velvet folds
    const fold = g.createLinearGradient(x, 0, x + 1.5, 0);
    fold.addColorStop(0, 'rgba(20,4,24,.5)'); fold.addColorStop(0.45, 'rgba(255,190,220,.16)'); fold.addColorStop(1, 'rgba(20,4,24,.5)');
    g.fillStyle = fold; g.fillRect(x, 0, 1.5, Y);
  }
  for (let i = 0; i < 9; i++) { // felt notes pinned to it
    const x = rnd() * X, y = Y * (0.16 + rnd() * 0.6), tint = shade(t.far, 30);
    g.fillStyle = tint; g.beginPath(); g.ellipse(x, y, 0.34, 0.25, -0.4, 0, 7); g.fill();
    line(g, tint, 0.1, [x + 0.28, y - 0.1], [x + 0.28, y - 1.3], [x + 0.75, y - 1]);
  }
}
const shadeHex = (hex, by) => '#' + rgb(hex).map((v) => Math.max(0, Math.min(255, v + by)).toString(16).padStart(2, '0')).join('');

// ---- the level itself, drawn once; `u` is pixels per tile, with one tile of margin all round
export function makeStage(L, u) {
  const t = THEMES[L.theme], c = canvas((L.w + 2) * u, (L.h + 2) * u), g = c.getContext('2d'), solid = (x, y) => x >= 0 && x < L.w && !'.z'.includes(cellAt(L, x, y)); // zips open, so draw() does them
  g.scale(u, u); g.translate(1, 1); g.lineCap = 'round'; g.lineJoin = 'round';

  (L.hints || []).forEach(([x, y, word]) => {
    g.font = '900 1.15px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center';
    g.lineWidth = 0.34; g.strokeStyle = shade(t.sky, -70); g.strokeText(word, x, y);
    g.fillStyle = '#fff8e6'; g.fillText(word, x, y);
  });
  if (L.home) drawHome(g, u, L.goal, L.home);
  L.pegs.forEach(([x, y]) => drawPeg(g, u, x, y));
  L.pins.forEach((p) => drawPin(g, u, p));

  const runs = (test) => { // neighbouring cells of a row joined into strips
    const out = [];
    for (let y = 0; y < L.h; y++) for (let x = 0, from = -1; x <= L.w; x++) {
      if (x < L.w && test(x, y)) { if (from < 0) from = x; } else if (from >= 0) { out.push([from, x, y]); from = -1; }
    }
    return out;
  };
  for (let x = 0; x < L.w; x++) { // pits: columns open at the bottom fade to dark, so a hole reads as a hole
    if (cellAt(L, x, L.h - 1) !== '.') continue;
    const tops = [-1, 1].map((d) => { for (let k = x + d; k >= 0 && k < L.w; k += d) if (solid(k, L.h - 1)) { let y = L.h - 1; while (y > 0 && solid(k, y - 1)) y--; return y; } return L.h; });
    const top = Math.min(...tops) - 0.3, grad = g.createLinearGradient(0, top, 0, L.h + 1);
    grad.addColorStop(0, 'rgba(20,14,40,0)'); grad.addColorStop(0.45, 'rgba(20,14,40,.35)'); grad.addColorStop(1, 'rgba(20,14,40,.75)');
    g.fillStyle = grad; g.fillRect(x - 0.02, top, 1.04, L.h + 1 - top);
  }
  const body = new Path2D();
  runs(solid).forEach(([a, b, y]) => body.rect(a, y, b - a, y === L.h - 1 ? 2 : 1));
  shadow(g, u, 0.12, 0.35, 0.45);
  g.fillStyle = fabric(t.body, t.weave || 'linen'); g.fill(body); noShadow(g);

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
    if (t.edge === 'straw') return strawTrim(g, u, a, b, y, t);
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
  L.pockets.forEach((p) => drawPocket(g, u, p));
  if (!L.home) drawButtonhole(g, u, L.goal);
  return c;
}

// A felt pocket sewn on: each pair has its own colour and symbol. The button goes in at the top.
const POCKETS = { 1: '#e07b3c', 2: '#5aa55a', 3: '#9b6fc4', 4: '#d94f7a' };
function drawPocket(g, u, { x, y, id }) {
  const c = POCKETS[id], w = 0.68, top = -0.58, bottom = 0.6;
  g.save(); g.translate(x, y);
  const shape = () => { g.beginPath(); g.moveTo(-w, top); g.lineTo(w, top); g.lineTo(w, bottom - 0.25); g.quadraticCurveTo(w, bottom, w - 0.25, bottom); g.lineTo(-w + 0.25, bottom); g.quadraticCurveTo(-w, bottom, -w, bottom - 0.25); g.closePath(); };
  shadow(g, u, 0.07, 0.18, 0.5); shape(); g.fillStyle = INK; g.fill(); noShadow(g);
  g.save(); g.scale(0.93, 0.94); shape(); g.fillStyle = fabric(c, 'felt'); g.fill(); g.restore();
  g.fillStyle = shadeHex(c, -95); g.beginPath(); g.moveTo(-w * 0.86, top + 0.04); g.quadraticCurveTo(0, top + 0.42, w * 0.86, top + 0.04); g.closePath(); g.fill(); // the open mouth, dark inside
  g.strokeStyle = shadeHex(c, 60); g.lineWidth = 0.06; g.beginPath(); g.moveTo(-w * 0.86, top + 0.04); g.quadraticCurveTo(0, top + 0.42, w * 0.86, top + 0.04); g.stroke();
  g.setLineDash([0.1, 0.08]); g.strokeStyle = '#fff3d6'; g.lineWidth = 0.045;
  g.beginPath(); g.moveTo(-w + 0.14, top + 0.12); g.lineTo(-w + 0.14, bottom - 0.25); g.quadraticCurveTo(-w + 0.14, bottom - 0.13, -w + 0.27, bottom - 0.13); g.lineTo(w - 0.27, bottom - 0.13); g.quadraticCurveTo(w - 0.14, bottom - 0.13, w - 0.14, bottom - 0.25); g.lineTo(w - 0.14, top + 0.12); g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#fff3d6'; g.translate(0, 0.2); const s2 = 0.2; g.beginPath(); // which pair: heart, star, moon, flower
  if (id === '1') { g.moveTo(0, s2); g.bezierCurveTo(-s2 * 1.6, -s2 * 0.2, -s2 * 0.6, -s2 * 1.3, 0, -s2 * 0.45); g.bezierCurveTo(s2 * 0.6, -s2 * 1.3, s2 * 1.6, -s2 * 0.2, 0, s2); }
  else if (id === '2') for (let i = 0; i < 10; i++) { const rr = i % 2 ? s2 * 0.45 : s2 * 1.05, a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  else if (id === '3') { g.arc(0, 0, s2, 0.6, Math.PI * 2 - 0.6); g.arc(s2 * 0.45, 0, s2 * 0.75, Math.PI * 2 - 0.9, 0.9, true); }
  else for (let i = 0; i < 5; i++) { const a = i * 1.257; g.moveTo(Math.cos(a) * s2 * 0.55 + s2 * 0.42, Math.sin(a) * s2 * 0.55); g.arc(Math.cos(a) * s2 * 0.55, Math.sin(a) * s2 * 0.55, s2 * 0.42, 0, 7); }
  g.fill();
  g.restore();
}

// Zipped cloth: two panels of tape joined by bright metal teeth, which open out once the pull is touched. k: seconds since, or -1.
function drawZips(g, L, k, t) {
  const open = k < 0 ? 0 : Math.min(1, k / 0.35);
  if (open >= 1) return;
  const z = (x, y) => cellAt(L, x, y) === 'z', tape = shadeHex(t.body, -80);
  g.globalAlpha = 1 - open;
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    if (!z(x, y)) continue;
    const up = z(x, y - 1) || z(x, y + 1), spread = open * 0.5;
    g.fillStyle = fabric(tape, 'denim');
    if (up) { g.fillRect(x - spread, y, 0.5, 1.02); g.fillRect(x + 0.5 + spread, y, 0.5, 1.02); }
    else { g.fillRect(x, y - spread, 1.02, 0.5); g.fillRect(x, y + 0.5 + spread, 1.02, 0.5); }
    g.strokeStyle = shadeHex(tape, 50); g.lineWidth = 0.04; g.setLineDash([0.1, 0.08]); // stitched edges of the tape
    g.beginPath(); if (up) { g.moveTo(x + 0.1 - spread, y); g.lineTo(x + 0.1 - spread, y + 1); g.moveTo(x + 0.9 + spread, y); g.lineTo(x + 0.9 + spread, y + 1); } else { g.moveTo(x, y + 0.1 - spread); g.lineTo(x + 1, y + 0.1 - spread); g.moveTo(x, y + 0.9 + spread); g.lineTo(x + 1, y + 0.9 + spread); } g.stroke(); g.setLineDash([]);
    for (let i = 0; i < 5; i++) { // the teeth: interlocking metal, alternating sides
      const side = i % 2 ? 1 : -1, off = side * spread, along = i * 0.2 + 0.02;
      g.fillStyle = INK;
      if (up) g.fillRect(x + 0.5 + off + (side > 0 ? -0.04 : -0.2), y + along - 0.01, 0.24, 0.18);
      else g.fillRect(x + along - 0.01, y + 0.5 + off + (side > 0 ? -0.04 : -0.2), 0.18, 0.24);
      g.fillStyle = side > 0 ? '#d9dde6' : '#f4f6fa';
      if (up) g.fillRect(x + 0.5 + off + (side > 0 ? -0.02 : -0.18), y + along + 0.01, 0.2, 0.14);
      else g.fillRect(x + along + 0.01, y + 0.5 + off + (side > 0 ? -0.02 : -0.18), 0.14, 0.2);
    }
  }
  g.globalAlpha = 1;
}

function drawPull(g, [x, y], now) { // the zipper pull: a metal slider and a ring with a felt tag, swinging a little
  g.save(); g.translate(x, y - 0.55); g.rotate(Math.sin(now * 2.5) * 0.25);
  g.fillStyle = INK; g.beginPath(); g.roundRect(-0.22, -0.12, 0.44, 0.3, 0.08); g.fill();
  g.fillStyle = '#e8ebf1'; g.beginPath(); g.roundRect(-0.18, -0.08, 0.36, 0.22, 0.06); g.fill();
  g.strokeStyle = INK; g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0.42, 0.2, 0, 7); g.stroke();
  g.strokeStyle = '#d9dde6'; g.lineWidth = 0.08; g.beginPath(); g.arc(0, 0.42, 0.2, 0, 7); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.roundRect(-0.2, 0.62, 0.4, 0.42, 0.1); g.fill();
  g.fillStyle = YARN; g.beginPath(); g.roundRect(-0.16, 0.66, 0.32, 0.34, 0.08); g.fill();
  g.setLineDash([0.06, 0.05]); g.strokeStyle = '#ffd2dc'; g.lineWidth = 0.03; g.beginPath(); g.roundRect(-0.11, 0.71, 0.22, 0.24, 0.05); g.stroke(); g.setLineDash([]);
  g.restore();
}

function drawSpool(g, [x, y], used, now) { // a wooden spool; reached, its thread is yours
  const bob = used ? 0 : Math.sin(now * 2) * 0.05;
  g.save(); g.translate(x, y + 0.1 + bob);
  const wood = '#d9a86c', end = (yy) => { g.fillStyle = INK; g.beginPath(); g.ellipse(0, yy, 0.46, 0.15, 0, 0, 7); g.fill(); g.fillStyle = wood; g.beginPath(); g.ellipse(0, yy, 0.42, 0.12, 0, 0, 7); g.fill(); };
  end(0.36);
  g.fillStyle = shade(wood, -30); g.fillRect(-0.16, -0.36, 0.32, 0.72);
  if (!used) {
    g.fillStyle = INK; g.beginPath(); g.roundRect(-0.36, -0.33, 0.72, 0.66, 0.08); g.fill();
    g.fillStyle = '#7fc7d9'; g.beginPath(); g.roundRect(-0.33, -0.3, 0.66, 0.6, 0.06); g.fill();
    for (let i = 0; i < 6; i++) line(g, '#b9e6f0', 0.03, [-0.32, -0.25 + i * 0.1], [0.32, -0.21 + i * 0.1]);
  }
  end(-0.36);
  g.fillStyle = shade(wood, -60); g.beginPath(); g.ellipse(0, -0.36, 0.08, 0.03, 0, 0, 7); g.fill();
  g.restore();
}

function strawTrim(g, u, a, b, y, t) { // a thick fringe of hay instead of felt
  const rnd = dice(a * 31 + y * 17 + 1);
  shadow(g, u, 0.06, 0.14, 0.45); line(g, shade(t.trim, -30), 0.3, [a + 0.1, y + 0.14], [b - 0.1, y + 0.14]); noShadow(g);
  for (let i = 0; i < (b - a) * 22; i++) {
    const x = a + rnd() * (b - a), lean = (rnd() - 0.5) * 0.5, low = 0.2 + rnd() * 0.42;
    line(g, shade(t.trim, (rnd() - 0.55) * 80), 0.055, [x, y + rnd() * 0.08], [Math.max(a, Math.min(b, x + lean)), y + low]);
  }
  line(g, shade(t.trim, 20), 0.07, [a, y + 0.04], [b, y + 0.04]);
}

function drawPeg(g, u, x, y) { // the same bright brass knob in every chapter, so a peg reads as a peg
  g.fillStyle = 'rgba(255,248,225,.45)'; g.beginPath(); g.arc(x, y, 0.5, 0, 7); g.fill(); // a pale halo
  g.setLineDash([0.1, 0.09]); g.strokeStyle = '#fff3d6'; g.lineWidth = 0.05; g.beginPath(); g.arc(x, y, 0.44, 0, 7); g.stroke(); g.setLineDash([]);
  shadow(g, u, 0.06, 0.12, 0.55);
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, 0.27, 0, 7); g.fill(); noShadow(g);
  g.fillStyle = '#e9b949'; g.beginPath(); g.arc(x, y, 0.22, 0, 7); g.fill();
  g.fillStyle = '#c48a1f'; g.beginPath(); g.arc(x + 0.03, y + 0.04, 0.13, 0, 7); g.fill();
  g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(x - 0.07, y - 0.07, 0.07, 0, 7); g.fill();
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


function drawHome(g, u, { x, y }, kind) { // home: a coat with one button missing, later worn by a scarecrow
  const wool = '#b23a48';
  g.save(); g.translate(x, y + 0.5);
  if (kind === 'scarecrow') {
    line(g, '#6b4326', 0.26, [0, 0.1], [0, -5]); line(g, '#6b4326', 0.22, [-2.5, -1.7], [-1.4, -3.9], [1.4, -3.9], [2.5, -1.7]);
    for (const side of [-1, 1]) for (let i = -3; i <= 3; i++) line(g, i % 2 ? '#f2d16b' : '#d9ac45', 0.09, [side * 2.35, -1.5], [side * (2.45 + i * 0.09), -0.85 + Math.abs(i) * 0.05]);
  }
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
  if (kind === 'scarecrow') {
    shadow(g, u, 0.08, 0.2, 0.45); g.fillStyle = fabric('#d9bd8b', 'linen'); g.beginPath(); g.ellipse(0, -5.2, 0.85, 0.9, 0, 0, 7); g.fill(); // a sack for a head
    g.fillStyle = fabric('#5a4a7a', 'felt'); g.beginPath(); g.moveTo(-0.75, -5.75); g.lineTo(-0.2, -7.2); g.lineTo(0.35, -6.9); g.lineTo(0.75, -5.75); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(0, -5.75, 1.45, 0.24, -0.05, 0, 7); g.fill(); noShadow(g);
    for (const ex of [-0.3, 0.3]) { g.fillStyle = INK; g.beginPath(); g.arc(ex, -5.25, 0.11, 0, 7); g.fill(); }
    g.setLineDash([0.12, 0.09]); g.strokeStyle = INK; g.lineWidth = 0.07; g.beginPath(); g.arc(0, -5.1, 0.42, 0.5, 2.64); g.stroke(); g.setLineDash([]);
  }
  line(g, GOLD, 0.07, [-0.16, -0.66], [0.16, -0.34]); line(g, GOLD, 0.07, [0.16, -0.66], [-0.16, -0.34]); // where it came off
  g.restore();
}


function drawButton(g, x, y, r, angle, face) {
  g.save(); g.translate(x, y);
  g.fillStyle = INK; g.beginPath(); g.arc(0, 0, r * 1.12, 0, 7); g.fill();
  g.fillStyle = GOLD; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  if (face) { // a pale edge outside the dark one: the hero parts from any ground, gold and tan too
    g.strokeStyle = 'rgba(255,250,235,.8)'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(0, 0, r * 1.17, 0, 7); g.stroke();
  }
  if (face) { // the hero: its own ring and holes in a quiet gold just off the button's, so the face is what you see
    g.strokeStyle = '#e8a733'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, 0, r * 0.7, 0, 7); g.stroke();
    g.strokeStyle = '#ffe9a8'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(0, 0, r * 0.86, 3.5, 5.1); g.stroke();
    g.save(); g.rotate(angle); g.fillStyle = '#e39f2c';
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.arc(a * r * 0.26, b * r * 0.26, r * 0.12, 0, 7); g.fill(); }
    g.restore();
    drawFace(g, r, face, true); drawFace(g, r, face, false);
    g.restore();
    return;
  }
  g.strokeStyle = '#c98a1c'; g.lineWidth = r * 0.14; g.beginPath(); g.arc(0, 0, r * 0.7, 0, 7); g.stroke();
  g.strokeStyle = '#ffe9a8'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(0, 0, r * 0.86, 3.5, 5.1); g.stroke();
  g.rotate(angle); g.fillStyle = INK;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.arc(a * r * 0.24, b * r * 0.24, r * 0.13, 0, 7); g.fill(); }
  g.restore();
}

// The button's face: it looks where it rolls, blinks, and shows how it feels. mood: look, scared, happy, strain.
// Drawn twice: first a thin, soft cream edge round every part (halo), then the face itself, so it reads on the button.
function drawFace(g, r, { dir = 1, mood = 'look', blink = false }, halo) {
  const ex = r * 0.3, ey = -r * 0.08, look = dir * r * 0.1, eye = r * 0.16, rim = halo ? r * 0.045 : 0, cream = 'rgba(255,248,230,.7)';
  const line = (w, path) => { g.lineWidth = w + rim * 2; g.strokeStyle = halo ? cream : INK; path(); g.stroke(); };
  const blob = (color, path) => { path(); if (halo) { g.lineWidth = rim * 2; g.strokeStyle = cream; g.stroke(); } else { g.fillStyle = color; g.fill(); } };
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const x = side * ex + look;
    if (blink || mood === 'happy') { line(r * 0.12, () => { g.beginPath(); g.arc(x, ey + eye * 0.4, eye * 0.85, Math.PI * 1.15, Math.PI * 1.85); }); continue; }
    if (mood === 'strain') { line(r * 0.12, () => { g.beginPath(); g.moveTo(x + side * eye, ey - eye * 0.7); g.lineTo(x - side * eye * 0.6, ey); g.lineTo(x + side * eye, ey + eye * 0.7); }); continue; } // > <
    const big = mood === 'scared' ? 1.3 : 1;
    blob('#fff', () => { g.beginPath(); g.ellipse(x, ey, eye * big, eye * 1.25 * big, 0, 0, 7); });
    if (halo) continue;
    g.lineWidth = r * 0.06; g.strokeStyle = INK; g.stroke(); // the white of the eye, outlined
    g.fillStyle = INK; g.beginPath(); g.ellipse(x + dir * eye * 0.3, ey + eye * 0.15, eye * 0.62, eye * 0.82, 0, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + dir * eye * 0.05, ey - eye * 0.3, eye * 0.26, 0, 7); g.fill();
  }
  const my = r * 0.38;
  if (mood === 'scared') blob(INK, () => { g.beginPath(); g.ellipse(look, my, r * 0.11, r * 0.14, 0, 0, 7); });
  else if (mood === 'happy') blob('#c22d52', () => { g.beginPath(); g.arc(look, my - r * 0.06, r * 0.19, 0.1, Math.PI - 0.1); g.closePath(); });
  else if (mood === 'strain') line(r * 0.1, () => { g.beginPath(); g.moveTo(look - r * 0.14, my); g.lineTo(look + r * 0.14, my); });
  else line(r * 0.1, () => { g.beginPath(); g.arc(look, my - r * 0.1, r * 0.13, 0.4, Math.PI - 0.4); });
  if (!halo) { g.fillStyle = 'rgba(240,80,120,.6)'; for (const side of [-1, 1]) { g.beginPath(); g.ellipse(side * r * 0.55 + look, r * 0.22, r * 0.12, r * 0.075, 0, 0, 7); g.fill(); } } // cheeks
}

// The goal: a felt sewing basket with buttons peeking over the rim. The button hops in to join them.
function drawButtonhole(g, u, { x, y }) {
  const wicker = '#c98d4e', dark = '#8a5a2b', top = -0.15, bottom = 0.5;
  g.save(); g.translate(x, y);
  g.strokeStyle = dark; g.lineWidth = 0.16; g.beginPath(); g.ellipse(0, top, 0.62, 0.75, 0, Math.PI, 0); g.stroke(); // the handle
  g.strokeStyle = wicker; g.lineWidth = 0.09; g.beginPath(); g.ellipse(0, top, 0.62, 0.75, 0, Math.PI, 0); g.stroke();
  for (const [bx, by, c, a] of [[-0.42, top - 0.12, '#7fc7d9', 0.4], [0.05, top - 0.2, YARN, 1.2], [0.45, top - 0.1, '#86c94f', 2]]) { // buttons waiting inside
    g.save(); g.translate(bx, by); g.rotate(a);
    g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 0.26, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.arc(0, 0, 0.22, 0, 7); g.fill();
    g.fillStyle = shade(c, -80); for (const d of [-1, 1]) { g.beginPath(); g.arc(d * 0.07, 0, 0.04, 0, 7); g.fill(); }
    g.restore();
  }
  const body = () => { g.beginPath(); g.moveTo(-0.95, top); g.lineTo(0.95, top); g.lineTo(0.78, bottom); g.quadraticCurveTo(0, bottom + 0.12, -0.78, bottom); g.closePath(); };
  shadow(g, u, 0.08, 0.2, 0.4); body(); g.fillStyle = fabric(wicker, 'linen'); g.fill(); noShadow(g);
  g.save(); body(); g.clip(); // woven bands
  for (let i = 0; i < 3; i++) { const yy = top + 0.18 + i * 0.2; for (let k = -5; k <= 5; k++) { g.fillStyle = (k + i) % 2 ? shade(wicker, -28) : shade(wicker, 18); g.beginPath(); g.ellipse(k * 0.2 + (i % 2) * 0.1, yy, 0.1, 0.075, 0, 0, 7); g.fill(); } }
  g.restore();
  g.fillStyle = fabric(YARN, 'felt'); g.beginPath(); g.roundRect(-1.02, top - 0.1, 2.04, 0.22, 0.11); g.fill(); // the rim, a felt band
  g.setLineDash([0.1, 0.08]); line(g, '#ffd2dc', 0.04, [-0.9, top + 0.01], [0.9, top + 0.01]); g.setLineDash([]);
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

// A thread hanging from a peg: at rest with a loop to grab, taut under the button, or snipped.
function hanging(g, [[x, y], [, end]], snipped, rider, now) {
  if (rider) return line(g, '#97234a', 0.26, [x, y - 0.1], [rider.x, rider.y - 0.1]), line(g, YARN, 0.2, [x, y - 0.1], [rider.x, rider.y - 0.1]);
  const sway = Math.sin(now * 1.8) * 0.12, bottom = snipped ? y + 0.9 : end - 0.32;
  for (const [color, width] of [['#97234a', 0.26], [YARN, 0.2]]) {
    g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x, y - 0.1); g.quadraticCurveTo(x, (y + bottom) / 2, x + sway, bottom);
    if (!snipped) g.arc(x + sway, bottom + 0.28, 0.28, -Math.PI / 2, Math.PI * 1.5);
    g.stroke();
  }
}

function sequin(g, x, y, now) {
  g.save(); g.translate(x, y); g.scale(0.75 + 0.25 * Math.abs(Math.cos(now * 1.5)), 1); // turns slowly on its thread
  const star = (r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? r * 0.52 : r; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); };
  star(0.5); g.fillStyle = g.strokeStyle = INK; g.lineWidth = 0.12; g.fill(); g.stroke();
  star(0.45); g.fillStyle = '#ffe07a'; g.fill();
  g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(-0.1, -0.12, 0.09, 0, 7); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(0, 0.04, 0.06, 0, 7); g.fill();
  g.restore();
}

// A finger hides the spot it sews: show that spot larger, above the finger, or beside it near the top edge.
export function drawLoupe(g, x, y, W, H, dpr) {
  const R = 50, zoom = 1.8, half = R / zoom, top = y - 100 < R + 6;
  const cx = top ? x + (x < W / 2 ? 110 : -110) : Math.max(R + 6, Math.min(W - R - 6, x)), cy = top ? R + 6 : y - 100;
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = INK; g.fill();
  g.save(); g.clip();
  g.drawImage(g.canvas, (x - half) * dpr, (y - half) * dpr, 2 * half * dpr, 2 * half * dpr, cx - R, cy - R, 2 * R, 2 * R);
  g.restore();
  g.lineWidth = 4; g.strokeStyle = '#fff3d6'; g.stroke();
  g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.lineWidth = 2; g.stroke(); // the needle's tip
  g.restore();
}

// ---- one frame
export function draw(g, view) {
  const { L, W, H, dpr, cam, backdrop, stage, stageUnit, lines, raw, chalk, hero, tail, lint, marks, cut, got, swing, pluck, bend, now, rings = [], ghost, shake = [0, 0] } = view, t = THEMES[L.theme];
  const left = cam.x - cam.sx / cam.scale, right = left + W / cam.scale, top = cam.y - cam.sy / cam.scale, bottom = top + H / cam.scale;
  const hem = L.h - 0.55, dx = Math.round(shake[0] * dpr), dy = Math.round(shake[1] * dpr);
  const key = [cam.x.toFixed(3), cam.y.toFixed(3), cam.scale.toFixed(3), cam.sx.toFixed(1), cam.sy.toFixed(1), W, H, dpr].join();
  const box = { left, right, top, bottom, hem, t }, moving = key !== layers.last || backdrop !== layers.backdrop || stage !== layers.stage;
  layers.last = key; layers.backdrop = backdrop; layers.stage = stage;
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (dx || dy) { g.fillStyle = t.hem; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
  if (moving) { layers.key = ''; back(g, view, box, dx, dy); } // the camera moves: straight onto the screen
  else { // still: kept, so the next frames only copy it
    if (layers.key !== key) bake(view, key, box);
    g.drawImage(layers.back, dx, dy);
  }

  g.setTransform(dpr, 0, 0, dpr, shake[0] * dpr, shake[1] * dpr);
  g.translate(cam.sx, cam.sy); g.scale(cam.scale, cam.scale); g.translate(-cam.x, -cam.y);
  g.lineCap = 'round'; g.lineJoin = 'round';

  g.save(); g.translate(0, 0.1); // the yarn's upper edge is what you roll on
  if (chalk) { g.setLineDash([0.3, 0.3]); for (const l of chalk) line(g, 'rgba(255,255,255,.9)', 0.13, ...l); g.setLineDash([]); }
  let hung = -1;
  for (const l of lines) {
    if (hangs(L, l)) { hung++; hanging(g, l, cut >> hung & 1, swing === hung ? hero : null, now + hung); continue; }
    const xs = l.map((p) => p[0]), from = Math.min(...xs), to = Math.max(...xs);
    const wave = pluck?.from === from && pluck.to === to ? Math.sin(pluck.t * 55) * Math.exp(-pluck.t * 5) * 0.45 : 0; // a plucked string
    let pts = wave ? l.map(([x, y]) => [x, y + wave * 4 * (x - from) * (to - x) / (to - from) ** 2]) : l;
    if (bend?.from === from && bend.to === to) { // drawn down under the button, like a bowstring
      const { x: bx, y: by, depth } = bend, sink = (x) => depth * (x < bx ? (x - from) / (bx - from || 1) : (to - x) / (to - bx || 1));
      pts = [...pts.map(([x, y]) => [x, y + sink(x)]), [bx, by + depth]].sort((a, b) => a[0] - b[0]);
    }
    yarn(g, pts, 0.2);
  }
  if (raw?.length > 1) yarn(g, raw, 0.2);
  g.restore();
  g.globalAlpha = 0.7; for (const [x, y] of marks) { line(g, YARN, 0.08, [x - 0.14, y - 0.14], [x + 0.14, y + 0.14]); line(g, YARN, 0.08, [x + 0.14, y - 0.14], [x - 0.14, y + 0.14]); } g.globalAlpha = 1; // where you fell: a cross-stitch

  drawZips(g, L, view.zip ?? -1, t);
  if (L.zips.length && !L.home && (view.zip ?? -1) < 0.35) drawButtonhole(g, stageUnit, L.goal); // the basket stays in front of a zipper
  if ((view.zip ?? -1) < 0) L.zips.forEach((p) => drawPull(g, p, now));
  L.spoolsAt.forEach((p, i) => drawSpool(g, p, (view.spools ?? 0) >> i & 1, now));
  L.stars.forEach(([x, y], i) => { if (!(got >> i & 1)) sequin(g, x, y + Math.sin(now * 2.4 + i * 2) * 0.07, now + i); });
  if (tail.length > 1) line(g, YARN, 0.1, ...tail);
  if (hero?.floor != null) { // a soft shadow on whatever is below, smaller the higher the button is
    const up = hero.floor - (hero.y + SIZE), k = Math.max(0, 1 - up / 7);
    if (k > 0) { g.fillStyle = `rgba(20,14,40,${0.28 * k})`; g.beginPath(); g.ellipse(hero.x, hero.floor + 0.04, 0.42 * (0.5 + 0.5 * k), 0.1 * (0.5 + 0.5 * k), 0, 0, 7); g.fill(); }
  }
  if (hero) {
    const lift = SIZE * (Math.hypot(1, hero.slope) - 1), pop = hero.pop ?? 1; // keeps the round button on top of a slope
    g.save();
    if (hero.sink != null) { g.beginPath(); g.rect(hero.x - 3, hero.sink - 6, 6, 6); g.clip(); } // dropping into the basket, behind its rim
    g.translate(hero.x, hero.y + SIZE - lift); g.scale((1 + hero.squash) * pop, (1 - hero.squash) * pop);
    drawButton(g, 0, -0.47, 0.47, hero.angle, hero.face); g.restore();
  }
  if (ghost) { g.save(); g.translate(ghost.x, ghost.y); g.globalAlpha = Math.min(1, ghost.life * 3); drawButton(g, 0, 0, 0.42, ghost.angle, { mood: 'scared', dir: ghost.dir }); g.restore(); }
  for (const ring of rings) { // a stitched ring that opens out: stars, the goal, coming back
    const k = ring.t / ring.life; if (k >= 1) continue;
    g.globalAlpha = 1 - k; g.setLineDash([0.12, 0.1]); line(g, ring.color, 0.09 * (1 - k) + 0.02);
    g.beginPath(); g.arc(ring.x, ring.y, ring.size * (0.2 + 0.8 * Math.sqrt(k)), 0, 7); g.stroke(); g.setLineDash([]);
  }
  g.globalAlpha = 1;
  for (const p of lint) { g.globalAlpha = Math.min(1, p.life * 3); g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, 0.09, 0, 7); g.fill(); }
  g.globalAlpha = 1;

  g.setTransform(1, 0, 0, 1, 0, 0);
  if (moving) front(g, view, box, dx, dy);
  else if (layers.front) { const h = Math.min(layers.front.height, g.canvas.height - layers.frontY); g.drawImage(layers.front, 0, 0, layers.front.width, h, dx, layers.frontY + dy, layers.front.width, h); } // the hem in front: whatever falls, falls behind it
}

// The camera's still layers, kept as two ready canvases in device pixels: behind (sky, level, side walls) and the hem in front.
const layers = { key: '', last: '', back: null, front: null, frontY: 0 };
function bake(view, key, box) {
  const { W, H, dpr } = view, cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  layers.key = key;
  if (layers.back?.width !== cw || layers.back.height !== ch) layers.back = canvas(cw, ch);
  back(layers.back.getContext('2d'), view, box, 0, 0);
  const y0 = hemTop(view, box);
  layers.frontY = y0;
  if (y0 >= ch) { layers.front = null; return; }
  if (layers.front?.width !== cw || layers.front.height < ch - y0) layers.front = canvas(cw, ch);
  const g = layers.front.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch - y0 + 2);
  front(g, view, box, 0, -y0);
}
const hemTop = ({ dpr, cam }, { hem }) => Math.max(0, Math.floor(((hem - 0.6 - cam.y) * cam.scale + cam.sy) * dpr) - 8);

function back(g, { L, W, H, dpr, cam, backdrop, stage, stageUnit }, { left, right, top, bottom, t }, dx, dy) {
  const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  const px = Math.max(0, Math.min(1, cam.x / L.w)), py = Math.max(0, Math.min(1, cam.y / L.h));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(backdrop, Math.round(-(backdrop.width - cw) * px) + dx, Math.round(-(backdrop.height - ch) * py) + dy);
  g.setTransform(dpr, 0, 0, dpr, dx, dy);
  g.translate(cam.sx, cam.sy); g.scale(cam.scale, cam.scale); g.translate(-cam.x, -cam.y);
  g.lineCap = 'round';
  g.drawImage(stage, -1, -1, stage.width / stageUnit, stage.height / stageUnit);
  g.fillStyle = fabric(shadeHex(t.body, -38), t.weave || 'linen'); // the sides: the same cloth, darker, so they don't pass for ground
  if (left < 0) g.fillRect(left, top, -left, bottom - top);
  if (right > L.w) g.fillRect(L.w, top, right - L.w, bottom - top);
  g.setLineDash([0.4, 0.3]);
  for (const x of [-0.18, L.w + 0.18]) line(g, shade(t.body, 60), 0.07, [x, top], [x, bottom]);
  g.setLineDash([]);
}

function front(g, { dpr, cam }, { left, right, bottom, hem, t }, dx, dy) { // the hem along the bottom
  g.setTransform(dpr, 0, 0, dpr, dx, dy);
  g.translate(cam.sx, cam.sy); g.scale(cam.scale, cam.scale); g.translate(-cam.x, -cam.y);
  g.lineCap = 'round';
  const from = Math.floor(left) - 1;
  g.beginPath(); g.moveTo(from, bottom + 1); g.lineTo(from, hem);
  for (let x = from; x < right + 1; x++) g.quadraticCurveTo(x + 0.5, hem - 0.55, x + 1, hem);
  g.lineTo(right + 2, bottom + 1); g.closePath();
  g.fillStyle = fabric(t.hem, 'denim'); g.fill();
  g.setLineDash([0.22, 0.18]); line(g, shade(t.hem, 60), 0.06, [left, hem + 0.3], [right, hem + 0.3]); g.setLineDash([]);
}

// ---- a chapter is done: felt confetti shot from both corners, and a ribbon that drops in. Sizes in CSS pixels.
const CONFETTI = [GOLD, YARN, '#7fc7d9', '#86c94f', '#ff9db2', '#fff3d6', '#9b7fd1'];
const KINDS = ['button', 'heart', 'star', 'strip'];
export function makeParty(W, H, title, sub) {
  const bits = Array.from({ length: 96 }, (_, i) => {
    const side = i % 2 ? 1 : -1, r = Math.random;
    return {
      kind: KINDS[i % 4], color: CONFETTI[(i >> 1) % CONFETTI.length], size: 11 + r() * 12,
      x: side < 0 ? -12 : W + 12, y: H * (0.7 + r() * 0.25), vx: -side * (180 + r() * 520) * Math.min(1.4, W / 900), vy: -(520 + r() * 720) * Math.min(1.3, H / 700),
      a: r() * 7, spin: (r() - 0.5) * 9, sway: r() * 7, wait: Math.floor(i / 32) * 0.35 + r() * 0.08,
    };
  });
  return { t: 0, bits, title, sub };
}

// Moves the party on by dt and draws it. Gives false once it is over.
export function drawParty(g, p, W, H, dpr, dt) {
  p.t += dt;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const fade = Math.min(1, Math.max(0, (6.5 - p.t) / 1));
  g.globalAlpha = fade;
  for (const b of p.bits) {
    if (p.t < b.wait) continue;
    const drag = Math.exp(-1.6 * dt);
    b.vx *= drag; b.vy = Math.min(b.vy * (b.vy < 0 ? drag : 1) + 950 * dt, 110);
    b.x += (b.vx + (b.vy > 0 ? Math.sin(p.t * 3 + b.sway) * 40 : 0)) * dt; b.y += b.vy * dt; b.a += b.spin * dt;
    g.save(); g.translate(b.x, b.y); g.rotate(b.a);
    confetto(g, b, p.t);
    g.restore();
  }
  ribbon(g, p, W, H);
  g.globalAlpha = 1;
  return p.t < 7.5;
}

function confetto(g, { kind, color, size: s, sway }, t) {
  g.fillStyle = color;
  if (kind === 'button') { // a little two-hole button in any colour
    g.beginPath(); g.arc(0, 0, s * 0.55, 0, 7); g.fill();
    g.strokeStyle = shade(color, -45); g.lineWidth = s * 0.08; g.beginPath(); g.arc(0, 0, s * 0.38, 0, 7); g.stroke();
    g.fillStyle = shade(color, -80); for (const dx of [-1, 1]) { g.beginPath(); g.arc(dx * s * 0.14, 0, s * 0.08, 0, 7); g.fill(); }
  }
  else if (kind === 'heart') {
    g.beginPath(); g.moveTo(0, s * 0.45);
    g.bezierCurveTo(-s * 0.9, -s * 0.15, -s * 0.35, -s * 0.75, 0, -s * 0.25);
    g.bezierCurveTo(s * 0.35, -s * 0.75, s * 0.9, -s * 0.15, 0, s * 0.45); g.fill();
  } else if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.25 : s * 0.6, a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.fill();
  } else { g.scale(1, Math.cos(t * 7 + sway)); g.fillRect(-s * 0.5, -s * 0.18, s, s * 0.36); } // a strip of felt, fluttering
}

function ribbon(g, { t, title, sub }, W, H) {
  const k = Math.min(1, Math.max(0, (t - 0.15) / 0.6)), back = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // drops in, overshoots a little
  if (k <= 0) return;
  const w = Math.min(520, W * 0.86), h = Math.min(86, H * 0.16), x = W / 2, y = -h + (Math.min(H * 0.17, 140) + h) * back;
  g.save(); g.translate(x, y); g.rotate(Math.sin(t * 2.2) * 0.02);
  g.shadowColor = 'rgba(20,14,40,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
  g.fillStyle = LAPEL;
  for (const side of [-1, 1]) { // the cut tails behind
    g.beginPath(); g.moveTo(side * w * 0.42, -h * 0.3); g.lineTo(side * (w * 0.5 + h * 0.55), -h * 0.3);
    g.lineTo(side * (w * 0.5 + h * 0.3), h * 0.12); g.lineTo(side * (w * 0.5 + h * 0.55), h * 0.55); g.lineTo(side * w * 0.42, h * 0.55); g.fill();
  }
  g.fillStyle = YARN; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 12); g.fill();
  g.shadowColor = 'transparent';
  g.setLineDash([9, 7]); g.lineWidth = 2.5; g.strokeStyle = '#ffd2dc';
  g.beginPath(); g.roundRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 8); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#fff3d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = (px) => `800 ${px}px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif`;
  g.font = font(Math.round(h * 0.36)); g.fillText(title, 0, -h * 0.1);
  g.font = font(Math.round(h * 0.2)); g.fillStyle = '#ffe07a'; g.fillText(sub, 0, h * 0.24);
  for (const side of [-1, 1]) drawButton(g, side * (w / 2 - h * 0.42), -h * 0.06, h * 0.2, t * side * 2); // two buttons sewn on
  g.restore();
}

// ---- the title: a felt label hung on two threads, a meadow, and the button rolling along a sewn path for ever.
// Drawn in "units" of min(W, H) / 13 CSS pixels, so it looks the same on a phone and a big screen.
export function makeTitle(W, H) {
  const u = Math.min(W, H) / 13, rnd = dice(11), X = W / u, Y = H / u;
  return {
    u, X, Y, t: 0, hop: 0,
    backdrop: null,
    tufts: Array.from({ length: Math.ceil(X / 1.6) }, (_, i) => ({ x: i * 1.6 + rnd() * 1.2, kind: rnd() < 0.45 ? 'flower' : 'grass', c: CONFETTI[Math.floor(rnd() * CONFETTI.length)], s: 0.7 + rnd() * 0.5 })),
    bits: Array.from({ length: 12 }, (_, i) => ({ kind: KINDS[i % 4], color: CONFETTI[i % CONFETTI.length], size: 0.5 + rnd() * 0.4, x: rnd() * X, y: rnd() * Y, a: rnd() * 7, spin: (rnd() - 0.5) * 1.5, sway: rnd() * 7, fall: 0.35 + rnd() * 0.4 })),
  };
}

// The title's still parts, drawn once into canvases in device pixels: sky, bank, and the label (which then only sways).
function bakeTitle(p, W, H, dpr, ground, path) {
  const { u, X, Y } = p;
  p.dpr = dpr;
  p.backdrop = makeBackdrop({ theme: 'meadow' }, 2, W, H, dpr);
  p.sky = canvas(W * dpr, H * dpr);
  let g = p.sky.getContext('2d');
  g.drawImage(p.backdrop, Math.round(-W * 0.125 * dpr), Math.round(-H * 0.05 * dpr));

  p.bankY = Math.max(0, Math.floor((ground - 1) * u * dpr));
  p.bank = canvas(W * dpr, H * dpr - p.bankY);
  g = p.bank.getContext('2d');
  g.setTransform(dpr * u, 0, 0, dpr * u, 0, -p.bankY); g.lineCap = 'round';
  const bank = () => { g.beginPath(); g.moveTo(-1, Y + 1); for (let x = -1; x <= X + 1; x += 0.5) g.lineTo(x, path(x) + 0.45); g.lineTo(X + 1, Y + 1); g.closePath(); };
  shadow(g, u * dpr, -0.1, 0.4, 0.35); bank(); g.fillStyle = fabric(THEMES.meadow.body, 'linen'); g.fill(); noShadow(g);
  g.save(); bank(); g.clip();
  g.beginPath(); for (let x = -1; x <= X + 1; x += 0.5) g.lineTo(x, path(x) + 0.45); for (let x = X + 1; x >= -1; x -= 0.5) g.lineTo(x, path(x) + 1.1 + Math.sin(x * 2.4) * 0.12);
  g.fillStyle = fabric(THEMES.meadow.trim, 'felt'); g.fill();
  g.setLineDash([0.25, 0.2]); line(g, shade(THEMES.meadow.body, 50), 0.07, ...Array.from({ length: Math.ceil(X) + 3 }, (_, i) => [i - 1, path(i - 1) + 1.6])); g.setLineDash([]);
  g.restore();

  g = canvas(1, 1).getContext('2d');
  g.font = TITLE_FONT(10);
  const words = X / Y < 1.1 ? ['Loose', 'Button'] : ['Loose Button'], widest = Math.max(...words.map((w) => g.measureText(w).width));
  const size = Math.min(3.1, (X * 0.88) / (widest / 10 + 1.3), Y * (words.length > 1 ? 0.11 : 0.15)), w = (widest * size) / 10 + size * 1.3, h = size * (words.length * 1.05 + 0.6); // never wider than the screen
  const cy = Math.min(Y * 0.3, Y * 0.44 - h / 2 - 0.3) + 0.4, pad = 1;
  const c = canvas((w + pad * 2) * u * dpr, (h + pad * 2) * u * dpr);
  g = c.getContext('2d');
  g.setTransform(u * dpr, 0, 0, u * dpr, c.width / 2, c.height / 2); g.lineCap = 'round'; g.lineJoin = 'round';
  shadow(g, u * dpr, 0.25, 0.5, 0.45);
  g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 0.7); g.fillStyle = fabric('#fff3d6', 'felt'); g.fill(); noShadow(g);
  g.beginPath(); g.roundRect(-w / 2 + 0.28, -h / 2 + 0.28, w - 0.56, h - 0.56, 0.45);
  g.setLineDash([0.32, 0.22]); g.lineWidth = 0.09; g.strokeStyle = YARN; g.stroke(); g.setLineDash([]);
  for (const side of [-1, 1]) { g.fillStyle = INK; g.beginPath(); g.arc(side * w * 0.34, -h / 2 + 0.35, 0.1, 0, 7); g.fill(); }
  g.font = TITLE_FONT(size); g.textAlign = 'center'; g.textBaseline = 'middle';
  words.forEach((word, i) => {
    const y = (i - (words.length - 1) / 2) * size * 1.05 + size * 0.05;
    g.lineWidth = size * 0.22; g.strokeStyle = '#97234a'; g.strokeText(word, 0, y + size * 0.07);
    g.fillStyle = YARN; g.fillText(word, 0, y);
    g.lineWidth = size * 0.035; g.setLineDash([size * 0.09, size * 0.08]); g.strokeStyle = '#ffd2dc'; g.strokeText(word, 0, y); g.setLineDash([]);
  });
  p.label = { c, w, h, cy };
}

const TITLE_FONT = (px) => `900 ${px}px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif`;
export function drawTitle(g, p, W, H, dpr, dt, label = true) {
  p.t += dt;
  const { u, X, Y, t } = p;
  const ground = Math.max(Y * 0.78, Y - 3.2), path = (x) => ground + Math.sin(x * 0.33 + 1) * 0.22;
  if (p.dpr !== dpr) bakeTitle(p, W, H, dpr, ground, path);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(p.sky, 0, 0); // sky and hills, baked once
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.scale(u, u); g.lineCap = 'round'; g.lineJoin = 'round';

  // falling felt bits, far behind
  g.globalAlpha = 0.75;
  for (const b of p.bits) {
    b.y += b.fall * dt; b.a += b.spin * dt;
    if (b.y > Y + 1) { b.y = -1; b.x = Math.random() * X; }
    g.save(); g.translate(b.x + Math.sin(t * 0.8 + b.sway) * 0.6, b.y); g.rotate(b.a); confetto(g, b, t * 0.4); g.restore();
  }
  g.globalAlpha = 1;

  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(p.bank, 0, p.bankY); g.setTransform(dpr * u, 0, 0, dpr * u, 0, 0); // the felt bank, baked once
  for (const f of p.tufts) { // grass and felt flowers peeking over the bank
    const x = f.x, y = path(x) + 0.5, sway = Math.sin(t * 1.4 + x) * 0.08;
    if (f.kind === 'grass') for (const d of [-0.18, 0, 0.18]) line(g, shade(THEMES.meadow.trim, -30), 0.09, [x + d, y], [x + d * 1.8 + sway, y - 0.55 * f.s]);
    else {
      line(g, shade(THEMES.meadow.trim, -40), 0.08, [x, y], [x + sway, y - 0.8 * f.s]);
      g.fillStyle = f.c; for (let i = 0; i < 5; i++) { const a = i * 1.257 + t * 0.2; g.beginPath(); g.arc(x + sway + Math.cos(a) * 0.17 * f.s, y - 0.8 * f.s + Math.sin(a) * 0.17 * f.s, 0.13 * f.s, 0, 7); g.fill(); }
      g.fillStyle = GOLD; g.beginPath(); g.arc(x + sway, y - 0.8 * f.s, 0.09 * f.s, 0, 7); g.fill();
    }
  }
  const lap = X + 4, speed = 2.4, bx = ((t * speed) % lap) - 2, r = 0.8; // the button rolls along, hopping now and then
  const sewn = []; for (let x = -1; x <= Math.min(X + 1, bx + 0.2); x += 0.4) sewn.push([x, path(x)]);
  if (sewn.length > 1) yarn(g, sewn, 0.26);
  const phase = (t * speed / 3.1) % 1, air = phase > 0.72 ? Math.sin((phase - 0.72) / 0.28 * Math.PI) : 0, lift = air * 1.9;
  const squash = phase < 0.08 ? (0.08 - phase) * 2.4 : phase > 0.7 && phase < 0.72 ? 0.15 : air > 0 ? -0.08 : 0;
  g.save(); g.translate(bx, path(bx) - lift); g.scale(1 + squash, 1 - squash); drawButton(g, 0, -r, r, bx / r, { dir: 1, mood: air > 0.2 ? 'happy' : 'look', blink: (t % 3.7) < 0.12, now: t }); g.restore();
  if (sewn.length > 1) { // the needle, leading the thread
    const [nx, ny] = sewn.at(-1);
    g.save(); g.translate(nx + 0.5, ny - 0.05); g.rotate(-0.25);
    g.fillStyle = '#d9dde6'; g.beginPath(); g.moveTo(0.9, 0); g.lineTo(-0.5, -0.07); g.lineTo(-0.5, 0.07); g.closePath(); g.fill();
    g.strokeStyle = '#8c93a3'; g.lineWidth = 0.03; g.beginPath(); g.ellipse(-0.38, 0, 0.09, 0.03, 0, 0, 7); g.stroke();
    g.restore();
  }

  if (!label) return { ground, labelBottom: 0 };
  // the name, on a felt label hung from two threads that sway a little
  const { w, h, cy } = p.label, swing = Math.sin(t * 1.1) * 0.025;
  for (const side of [-1, 1]) { // the threads from the top, pinned on the label
    const ax = X / 2 + side * w * 0.34, tx = X / 2 + Math.cos(swing) * side * w * 0.34 - Math.sin(swing) * (-h / 2 + 0.35), ty = cy + Math.sin(swing) * side * w * 0.34 + (-h / 2 + 0.35);
    line(g, '#97234a', 0.12, [ax, -1], [tx, ty]); line(g, YARN, 0.08, [ax, -1], [tx, ty]);
  }
  g.save(); g.translate(X / 2, cy); g.rotate(swing);
  g.drawImage(p.label.c, -p.label.c.width / (2 * dpr * u), -p.label.c.height / (2 * dpr * u), p.label.c.width / (dpr * u), p.label.c.height / (dpr * u));
  g.restore();
  return { ground, labelBottom: cy + h / 2 };
}
