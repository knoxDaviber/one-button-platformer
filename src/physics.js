// The rules of the game, with no drawing and no browser. The game and the level test both use step().
import { HZ, FEEL as F, THREAD, SIZE, PIN } from './config.js';

const DT = 1 / HZ;
const ticks = (s) => Math.round(s * HZ);
const COYOTE = ticks(F.coyote), BUFFER = ticks(F.buffer), GRACE = ticks(F.wallGrace);
const EPS = 1e-6;

// What happened in a step, for sound and particles.
export const EV = { JUMP: 1, LAND: 2, TURN: 4, WALLJUMP: 8, BOUNCE: 16, DIE: 32, WIN: 64, GRAB: 128, SNIP: 256, STAR: 512, PULL: 1024, TENSE: 2048, POCKET: 4096, ZIP: 8192, SPOOL: 16384 };

/* Map letters:
   #  cloth (solid)      =  elastic (solid, launches you)      ^ v < >  pins, pointing that way
   o  peg (hang thread from it)        *  star sequin (three per level)
   S  start              G  basket (goal)
   1 2 3 4  pockets: each number twice; roll into one, come out of the other, still moving the same way
   z  zipped cloth (solid until a zipper pull is touched)          p  zipper pull
   @  spool: the run stops, you sew the next stretch with the spool's thread (level.spools, in the order they are reached) and go on from there */
export function parse(level) {
  const rows = level.map;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const L = { ...level, w, h, cells: new Array(w * h).fill('.'), pins: [], pinsNear: Array.from({ length: w }, () => []), pegs: [], stars: [], start: null, goal: null, pockets: [], zips: [], spoolsAt: [] };
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if ('#=z'.includes(c)) L.cells[y * w + x] = c;
    else if ('1234'.includes(c)) L.pockets.push({ x: x + 0.5, y: y + 0.5, id: c });
    else if (c === 'p') L.zips.push([x + 0.5, y + 0.5]);
    else if (c === '@') L.spoolsAt.push([x + 0.5, y + 0.5]);
    else if ('^v<>'.includes(c)) {
      const pin = { x, y, c };
      L.pins.push(pin);
      for (const cx of [x - 1, x, x + 1]) L.pinsNear[cx]?.push(pin);
    }
    else if (c === 'o') L.pegs.push([x + 0.5, y + 0.5]);
    else if (c === '*') L.stars.push([x + 0.5, y + 0.5]);
    else if (c === 'S') L.start = { x: x + 0.5, y: y + 1 - SIZE };
    else if (c === 'G') L.goal = { x: x + 0.5, y: y + 0.5 };
    else if (c !== '.') throw new Error(`${level.name}: unknown map letter "${c}" at ${x},${y}`);
  }));
  if (!L.start || !L.goal) throw new Error(`${level.name}: needs S and G`);
  L.pockets.forEach((p, i) => { // each pocket knows its twin
    p.to = L.pockets.findIndex((q, j) => j !== i && q.id === p.id);
    if (p.to < 0 || L.pockets.filter((q) => q.id === p.id).length !== 2) throw new Error(`${level.name}: pocket ${p.id} needs exactly two`);
  });
  if (L.spoolsAt.length !== (level.spools || []).length) throw new Error(`${level.name}: ${L.spoolsAt.length} spools on the map, ${(level.spools || []).length} in spools`);
  return withThread(L, []);
}

// A thread that hangs: sew() makes it exactly two points, from a peg straight down.
export const hangs = (L, pts) => pts.length === 2 && L.pegs.some((p) => p[0] === pts[0][0] && p[1] === pts[0][1]);

// The level with these sewn lines in it. Lines are kept per column of tiles, so a lookup stays cheap.
export function withThread(L, lines) {
  const cols = Array.from({ length: L.w }, () => []);
  for (const pts of lines) for (let i = 1, xs = pts.map((p) => p[0]), from = Math.min(...xs), to = Math.max(...xs), len = span(pts); i < pts.length; i++) {
    const [a, b] = pts[i - 1][0] < pts[i][0] ? [pts[i - 1], pts[i]] : [pts[i], pts[i - 1]];
    if (tooSteep(a, b)) continue;
    const seg = { x0: a[0], y0: a[1], x1: b[0], m: (b[1] - a[1]) / (b[0] - a[0]), from, to, len };
    for (let c = Math.max(0, Math.floor(a[0] - 0.1)); c <= Math.min(L.w - 1, Math.floor(b[0] + 0.1)); c++) cols[c].push(seg);
  }
  const swings = lines.filter((pts) => hangs(L, pts)).map(([[x, y], end]) => ({ x, y, r: end[1] - y }));
  return { ...L, cols, swings };
}

const span = (pts) => pts.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
export const tooSteep = (a, b) => Math.abs(b[1] - a[1]) > THREAD.maxSlope * Math.abs(b[0] - a[0]);

export function newState(L, down = false) {
  return {
    t: 0, x: L.start.x, y: L.start.y, vy: 0, dir: L.facing || 1, ground: true, coyote: 0, buf: 0, down,
    slope: 0, seg: null,    // the thread underfoot
    rising: false,          // in a jump that letting go can still cut short
    wall: 0, grace: 0, wallDir: 0,
    swing: -1, angle: 0, spin: 0, cut: 0, // the thread you hang from; cut has a bit for every snipped one
    push: 0,                // sideways speed after a snip, until you touch something
    charge: 0,              // pull levels: how far the thread is drawn down, 0 to 1
    got: 0,                 // a bit for every sequin collected
    pocket: -1,             // the pocket you just came out of: not again until you are clear of it
    zip: 0,                 // 1 once a zipper pull was touched
    spools: 0,              // a bit for every spool reached
    status: 'run', ev: 0,
  };
}

export function cellAt(L, cx, cy) {
  if (cx < 0 || cx >= L.w) return '#'; // the level's sides are walls
  return cy < 0 || cy >= L.h ? '.' : L.cells[cy * L.w + cx];
}

// Zipped cloth is solid until the run touches a zipper pull. step() sets this from the state it moves.
let unzipped = false;
const hard = (L, cx, cy) => { const c = cellAt(L, cx, cy); return c !== '.' && !(c === 'z' && unzipped); };

function blocked(L, x, y) {
  const x1 = Math.floor(x + SIZE - EPS), y1 = Math.floor(y + SIZE - EPS);
  for (let cy = Math.floor(y - SIZE + EPS); cy <= y1; cy++)
    for (let cx = Math.floor(x - SIZE + EPS); cx <= x1; cx++)
      if (hard(L, cx, cy)) return true;
  return false;
}

// On a thread the button counts as round below its middle, so a slope can carry it over the corner of a ledge.
function roundBlocked(L, x, y) {
  return hard(L, Math.floor(x), Math.floor(y + SIZE - EPS))
    || [-SIZE + EPS, SIZE - EPS].some((dx) => [-SIZE + EPS, -EPS].some((dy) => hard(L, Math.floor(x + dx), Math.floor(y + dy))));
}

// The thread to stand on at x, for feet moving from (ox, of) to (x, f). Rolling follows the highest thread within
// reach; in the air you only land by coming through it from above.
function threadUnder(L, ox, of, x, f, rolling) {
  let best = null;
  const reach = Math.abs(x - ox) * THREAD.maxSlope * 1.5 + 0.03;
  for (const g of L.cols[Math.floor(x)] || []) {
    const y = g.y0 + g.m * (x - g.x0);
    if (rolling) {
      if (x < g.x0 - EPS || x > g.x1 + EPS || Math.abs(y - of) > reach) continue;
    } else {
      const before = of - (y + g.m * (ox - x)), after = f - y; // above is negative
      if (before > EPS || after < 0) continue;
      const cross = ox + (x - ox) * (before === after ? 0 : before / (before - after));
      if (cross < g.x0 - 0.01 || cross > g.x1 + 0.01) continue;
    }
    if (!best || y < best.y) best = { y, m: g.m, seg: g };
  }
  return best;
}

function launch(s, speed, ev) {
  s.vy = -speed; s.rising = true; s.ground = false; s.push = 0;
  s.buf = s.coyote = s.grace = 0; s.wall = 0; s.ev |= ev;
}

// Pull levels: holding draws the thread you roll on down like a bowstring; letting go throws you off it at a right angle.
// A long thread, drawn down near its middle and all the way, throws hardest.
export function pullDepth(seg, x) { // how deep a full pull sinks the button, in tiles
  const at = Math.max(0, Math.min(1, (x - seg.from) / (seg.to - seg.from)));
  return Math.min(1, 0.2 + 0.07 * seg.len) * Math.max(0.15, 4 * at * (1 - at));
}
function pull(s) {
  const { from, to } = s.seg, at = (s.x - from) / (to - from), lean = Math.hypot(1, s.slope);
  const full = Math.min(F.pullMax, F.pullMin + F.pullPerTile * s.seg.len * Math.max(0, 4 * at * (1 - at))); // the whole thread's length
  const v = full * (F.pullTap + (1 - F.pullTap) * s.charge);
  s.charge = 0;
  const vx = s.dir * F.speed + (v * s.slope) / lean;
  launch(s, v / lean, EV.PULL);
  s.rising = false; s.push = Math.max(1, Math.abs(vx)); s.dir = vx < 0 ? -1 : 1;
}

const turn = (s) => { s.dir = -s.dir; s.ev |= EV.TURN; };

// Moves the state on by one tick. `down` is the one button.
export function step(L, s, down) {
  if (s.status !== 'run') return s;
  s.t++; s.ev = 0; unzipped = s.zip > 0;
  s.buf = down && !s.down ? BUFFER : Math.max(0, s.buf - 1);
  s.down = down;
  if (s.swing >= 0) return swing(L, s);

  // On a thread in a pull level the button draws it down while held. Elsewhere a press jumps, unless the level only pulls.
  const onThread = L.pull && s.seg && (s.ground || s.coyote);
  if (onThread && down) { if (!s.charge) s.ev |= EV.TENSE; s.charge = Math.min(1, s.charge + DT / F.pullCharge); }
  else if (onThread && s.charge) pull(s);
  else if (!onThread) s.charge = 0;
  if (s.buf && !onThread && (!L.pull || L.jump)) {
    if (s.ground || s.coyote) launch(s, F.jump, EV.JUMP);
    else if (s.grace) { s.dir = -s.wallDir; launch(s, F.wallJump, EV.WALLJUMP); }
  }
  if (s.rising && !down && s.vy < 0) { s.vy *= F.cut; s.rising = false; }
  if (s.vy >= 0) s.rising = false;

  const ox = s.x, feet = s.y + SIZE, was = s.ground;
  const nx = ox + s.dir * (s.push || F.speed * (1 - F.pullSlow * s.charge)) * DT / (was ? Math.hypot(1, s.slope) : 1);

  // rolling along a thread
  const line = was && threadUnder(L, ox, feet, nx, feet, true);
  const climb = F.stepUp + SIZE * Math.abs(s.slope);
  if (line && !roundBlocked(L, nx, line.y - SIZE)) {
    s.x = nx; s.y = line.y - SIZE; s.slope = line.m; s.seg = line.seg; s.vy = 0; s.wall = s.grace = s.coyote = 0;
    return touch(L, s);
  }
  s.slope = 0;

  const hang = down && Math.abs(s.vy) < F.hangSpeed;
  s.vy = Math.min(s.vy + F.gravity * (s.push ? F.flingGravity : hang ? F.hangGravity : 1) * DT, F.maxFall);
  if (s.wall && s.vy > F.wallSlide) s.vy = F.wallSlide;

  // sideways
  s.wall = 0;
  if (!blocked(L, nx, s.y)) {
    if (line && line.y < feet - EPS) turn(s); // the thread runs into a ceiling here
    else s.x = nx;
  } else {
    const top = Math.floor(feet - EPS) - SIZE; // standing on the cell the feet are in
    if (s.vy >= 0 && s.y - top <= climb && !blocked(L, nx, top)) { s.x = nx; s.y = top; }
    else {
      s.x = s.dir > 0 ? Math.floor(nx + SIZE) - SIZE : Math.floor(nx - SIZE) + 1 + SIZE;
      if (was) turn(s);
      else { s.wall = s.wallDir = s.dir; s.push = 0; }
    }
  }
  s.grace = s.wall ? GRACE : Math.max(0, s.grace - 1);

  // up and down
  const ny = s.y + s.vy * DT, y0 = s.y + SIZE;
  const net = !was && threadUnder(L, ox, Math.min(y0, feet), s.x, ny + SIZE, false);
  s.ground = false;
  if (net && !blocked(L, s.x, net.y - SIZE)) {
    s.y = net.y - SIZE; s.slope = net.m; s.seg = net.seg; land(s, was);
  } else if (!blocked(L, s.x, ny)) s.y = ny;
  else if (s.vy > 0) {
    const cy = Math.floor(ny + SIZE);
    s.y = cy - SIZE;
    if ([s.x - SIZE + EPS, s.x + SIZE - EPS].some((x) => cellAt(L, Math.floor(x), cy) === '=')) {
      s.vy = -F.bounce; s.rising = false; s.grace = s.push = 0; s.ev |= EV.BOUNCE;
    } else { s.seg = null; land(s, was); }
  } else {
    const slip = [0.1, 0.2, F.nudge].flatMap((d) => [d, -d]).find((d) => !blocked(L, s.x + d, ny));
    if (slip === undefined) { s.vy = 0; s.rising = false; }
    else { s.x += slip; s.y = ny; }
  }
  s.coyote = s.ground ? 0 : was && s.vy > 0 ? COYOTE : Math.max(0, s.coyote - 1);
  return touch(L, s);
}

function land(s, was) {
  if (!was) s.ev |= EV.LAND;
  s.vy = 0; s.ground = true; s.grace = s.push = 0;
}

// Hanging from a thread. The press that jumps elsewhere snips it here.
function swing(L, s) {
  const w = L.swings[s.swing];
  if (s.buf) {
    const v = w.r * s.spin * Math.cos(s.angle);
    s.vy = -w.r * s.spin * Math.sin(s.angle);
    s.push = Math.abs(v); s.dir = v < 0 ? -1 : 1;
    s.cut |= 1 << s.swing; s.swing = -1; s.buf = 0; s.ev |= EV.SNIP;
    return touch(L, s);
  }
  s.spin -= (F.swingGravity / w.r) * Math.sin(s.angle) * DT;
  const angle = s.angle + s.spin * DT, x = w.x + w.r * Math.sin(angle), y = w.y + w.r * Math.cos(angle);
  if (blocked(L, x, y)) s.spin = -s.spin;
  else { s.angle = angle; s.x = x; s.y = y; }
  s.dir = s.spin < 0 ? -1 : 1;
  return touch(L, s);
}

function grab(L, s) {
  const i = L.swings.findIndex((w, i) => !(s.cut >> i & 1) && Math.hypot(s.x - w.x, s.y - w.y - w.r) < F.swingReach);
  if (i < 0) return;
  const w = L.swings[i], widest = Math.cos((F.swingAngle * Math.PI) / 180);
  s.swing = i; s.angle = Math.atan2(s.x - w.x, s.y - w.y);
  s.spin = s.dir * Math.sqrt((2 * F.swingGravity / w.r) * Math.max(0, Math.cos(s.angle) - widest));
  s.vy = s.buf = s.coyote = s.grace = s.wall = s.slope = s.push = 0; s.seg = null; s.ground = s.rising = false; s.ev |= EV.GRAB;
}

function touch(L, s) {
  if (s.y > L.h + 1 || L.pinsNear[Math.floor(s.x)]?.some((p) => hitsPin(p, s))) { s.status = 'dead'; s.ev |= EV.DIE; }
  else if (Math.abs(s.x - L.goal.x) < 0.8 && Math.abs(s.y - L.goal.y) < 1.1) { s.status = 'won'; s.ev |= EV.WIN; }
  else if (L.spoolsAt.some(([x, y], i) => !(s.spools >> i & 1) && Math.hypot(s.x - x, s.y - y) < 0.75 && (s.spools |= 1 << i))) { s.status = 'spool'; s.ev |= EV.SPOOL; }
  else {
    if (!s.zip && L.zips.some(([x, y]) => Math.hypot(s.x - x, s.y - y) < 0.75)) { s.zip = 1; unzipped = true; s.ev |= EV.ZIP; }
    if (s.pocket >= 0 && Math.hypot(s.x - L.pockets[s.pocket].x, s.y - L.pockets[s.pocket].y) > 0.95) s.pocket = -1;
    const into = s.pocket < 0 && s.swing < 0 ? L.pockets.findIndex((p) => Math.hypot(s.x - p.x, s.y - p.y) < 0.55) : -1;
    if (into >= 0) { // through the pocket: out of its twin, moving the same way
      const out = L.pockets[into].to;
      s.x = L.pockets[out].x; s.y = L.pockets[out].y; s.pocket = out;
      s.ground = false; s.seg = null; s.slope = 0; s.coyote = 0; s.charge = 0; s.ev |= EV.POCKET;
    }
    if (s.swing < 0 && L.swings.length) grab(L, s);
  }
  L.stars.forEach(([x, y], i) => {
    if (!(s.got >> i & 1) && Math.hypot(s.x - x, s.y - y) < F.starReach) { s.got |= 1 << i; s.ev |= EV.STAR; }
  });
  return s;
}

// The deadly part is a narrow column in the cell, a little shorter than the drawn pin.
function hitsPin({ x, y, c }, s) {
  const lying = c === '<' || c === '>';
  const cx = lying ? x + (c === '<' ? 0.6 : 0.4) : x + 0.5, cy = lying ? y + 0.5 : y + (c === '^' ? 0.6 : 0.4);
  const hw = lying ? 0.4 : PIN, hh = lying ? PIN : 0.4, r = SIZE * 0.8;
  return Math.abs(s.x - cx) < hw + r && Math.abs(s.y - cy) < hh + r;
}
