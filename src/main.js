// Ties it together: sew first, then roll. Holds the screens, the input, the camera and the clock.
import { HZ, RESPAWN, THREAD } from './config.js';
import { LEVELS, CHAPTERS } from './levels.js';
import { dailyLevel, dailyIndex, today } from './daily.js';
import { parse, withThread, newState, step, EV, pullDepth } from './physics.js';
import { FEEL } from './config.js';
import { sew, lengthOf, inCloth, clearPath } from './thread.js';
import { makeBackdrop, makeStage, draw, drawLoupe, THEMES, makeParty, drawParty, makeTitle, drawTitle } from './render.js';
import { sound, play, wake, mute, music } from './sound.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game'), g = canvas.getContext('2d'), confetti = $('party'), pg = confetti.getContext('2d');
const STORE = 'loose-button';
const saved = { best: {}, daily: { day: 0, streak: 0 }, muted: false, told: {}, ...read() };
function read() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
function save() { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode: play on without saving */ } }

let mode = 'title';          // title, menu (the levels), sew, run, won
let index = 0, bare, L;      // the level's place in the list, then the level without and with your thread
let lines = [], raw = null, rawCost = 0, reach = THREAD.snap, tries = 0, marks = [];
let s, prev, held = new Set(), paused = false, deadFor = 0, clock = 0, last = 0;
let party = null, title = null, labelAt = 0, W, H, dpr, stage, stageUnit, backdrop, cam = null, hero = { angle: 0, squash: 0 }, tail = [], lint = [], pluck = null;

const used = () => lines.reduce((sum, l) => sum + lengthOf(l), 0);
const left = () => bare.thread - used() - (raw ? rawCost : 0);
const cost = (pts) => (pts.length > 1 ? lengthOf(sew(bare, pts, reach)) : 0); // the thread a drawn line takes once sewn
const seconds = (t) => (t / HZ).toFixed(1);

// ---- screens
function show(next) {
  mode = next;
  document.body.dataset.mode = mode;
  raw = null; held.clear();
  if (mode !== 'title' && !history.state) history.pushState(1, ''); // so a phone's Back goes to the levels, not off the page
  if (mode === 'title' || mode === 'menu') { music(0); document.body.style.background = THEMES.meadow.hem; }
  if (mode === 'title') {
    const played = LEVELS.some((l) => saved.best[l.name]), i = firstOpen(), all = LEVELS.every((l) => saved.best[l.name]);
    $('title').classList.toggle('fresh', !played);
    $('resume').textContent = !played ? '' : all ? 'Every level sewn. Try the daily!' : `${CHAPTERS[LEVELS[i].chapter]} · ${number(i)}. ${LEVELS[i].name}`;
    $('start').lastChild.textContent = played && !all ? 'Continue' : 'Play';
    dailyLabel();
  }
  if (mode === 'menu') {
    $('levels').replaceChildren(...CHAPTERS.flatMap((title, c) => {
      const head = document.createElement('h2'), row = document.createElement('div');
      head.textContent = title;
      LEVELS.forEach((level, i) => {
        if (level.chapter !== c) return;
        const b = document.createElement('button'), best = saved.best[level.name];
        b.className = best ? 'done' : ''; b.textContent = number(i);
        if (best) b.append(Object.assign(document.createElement('small'), { textContent: starRow(best.stars) }));
        b.setAttribute('aria-label', `${title}, level ${number(i)}, ${level.name}${best ? `, ${best.stars || 0} of 3 stars` : ''}`);
        b.onclick = () => { wake(); open(i); };
        row.append(b);
      });
      return [head, row];
    }));
  }
  if (mode === 'won') {
    const best = saved.best[bare.name], end = bare.daily || index === LEVELS.length - 1;
    $('won-title').textContent = bare.daily && s.got !== 7 ? 'Almost' : bare.home ? 'Sewn back on' : 'Buttoned up';
    $('won-stars').textContent = starRow(count(s.got));
    $('won-stats').textContent = `${seconds(s.t)} s with ${used().toFixed(1)} thread, ${tries} ${tries === 1 ? 'try' : 'tries'}`;
    $('won-best').textContent = !bare.daily ? `Best: ${seconds(best.t)} s, ${best.thread.toFixed(1)} thread`
      : s.got === 7 ? `Daily done. ${saved.daily.streak} in a row` : 'The daily needs all three stars';
    $('next').textContent = end ? 'All levels' : chapterEnd() ? 'Next chapter' : 'Next';
  }
  gauge();
}

function dailyLabel() {
  if (making) return;
  const { day, streak } = saved.daily, gap = today() - day;
  $('daily').textContent = gap === 0 ? `Daily done · ${streak} in a row` : gap === 1 && streak ? `Daily · ${streak} in a row` : 'Daily';
}

// The last level of a chapter, played as itself (not as a daily).
const chapterEnd = () => !bare.daily && LEVELS[index + 1]?.chapter !== bare.chapter;

// A tip that shows once ever, for things the game can't say with a picture. `point` is a button to wiggle.
let noteTimer = 0;
function tell(key, text, point) {
  if (saved.told[key]) return;
  saved.told[key] = 1; save();
  $('note').textContent = text; $('note').classList.remove('away');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').classList.add('away'), 5500);
  if (point) { $(point).classList.remove('nudge'); void $(point).offsetWidth; $(point).classList.add('nudge'); }
}

const number = (i) => i + 1 - LEVELS.findIndex((l) => l.chapter === LEVELS[i].chapter);
const count = (bits) => (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1);
const starRow = (n = 0) => '★'.repeat(n) + '☆'.repeat(3 - n);

// Phones: fill the screen and turn it sideways, once per visit. An iPhone can't, so there a tip asks.
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
let filled = false;
async function fillScreen() {
  if (!phone || filled) return;
  filled = true;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); }
  catch { if (innerHeight > innerWidth) tell('turn', 'Turn your phone sideways for a bigger level'); }
}

function open(i, daily) {
  fillScreen();
  index = i; bare = parse(daily ? { ...daily, daily: true, chalk: false, hints: undefined, day: today() } : LEVELS[i]); // a daily counts for the day it was opened
  lines = []; tries = 0; marks = []; s = null; tail = []; lint = []; cam = null;
  $('name').textContent = daily ? `Daily: ${bare.name}` : `${number(i)}. ${bare.name}`;
  document.body.style.background = THEMES[bare.theme].hem;
  music(bare.chapter);
  if (bare.pull && bare.jump && !daily) tell('mix', 'Now a press jumps on cloth, and draws the thread down on thread');
  rethread(); scenery(); show('sew');
}

function rethread() { L = withThread(bare, lines); gauge(); }

function gauge() {
  if (!bare) return;
  const rest = Math.max(0, left());
  $('spool').style.width = `${(rest / bare.thread) * 100}%`;
  $('rest').textContent = rest.toFixed(1);
  $('undo').disabled = !lines.length;
  $('tip').textContent = lines.length ? 'Sew more, or press Go'
    : bare.daily ? 'All three stars, hardly any thread to spare'
    : bare.pull && bare.jump ? 'Press on cloth to jump. On thread, hold and let go to fling'
    : bare.pull && bare.pegs.length ? 'Hang threads from pegs, sew paths to pull on'
    : bare.pull ? 'Sew a path. On it, hold to draw the thread down, let go to fling'
    : bare.pegs.length ? 'Drag down from a peg to hang a thread' : 'Drag across the level to sew a path';
}

function go() {
  wake(); tries++; paused = false; tail = []; deadFor = 0;
  show('run'); spawn();
}

function spawn() { s = newState(L, held.size > 0); prev = { ...s }; hero.angle = 0; hero.squash = 0; tail = []; clock = 0; pluck = null; }

function backToSewing() { s = null; tail = []; show('sew'); }

function next() { if (bare.daily || index === LEVELS.length - 1) show('menu'); else open(index + 1); }

// ---- the one button (and, before the run, the needle)
function press(id) {
  wake();
  if (mode === 'won') { if (performance.now() - wonAt > 500) next(); return; } // not with the last jump
  if (mode !== 'run') return;
  if (paused) { paused = false; held.add(id); s.down = true; return; }
  if (held.size) s.down = false; // a second finger is a new press
  held.add(id);
}
let wonAt = 0;

const tileAt = (e) => { // while sewing, where the camera is heading: it may still be zooming out after a run
  const c = mode === 'sew' ? view() : cam;
  return [(e.clientX - c.sx) / c.scale + c.x, (e.clientY - c.sy) / c.scale + c.y];
};
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (mode === 'title') { wake(); return open(firstOpen()); } // a tap anywhere plays
  if (mode !== 'sew') return press(e.pointerId);
  wake();
  if (raw || !cam) return;
  canvas.setPointerCapture(e.pointerId);
  const touch = e.pointerType === 'touch';
  reach = touch ? Math.max(THREAD.snap, Math.min(THREAD.touchMax, THREAD.touch / view().scale)) : THREAD.snap;
  raw = []; raw.id = e.pointerId; raw.finger = touch && [e.clientX, e.clientY]; rawCost = 0; stitch(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (raw?.id !== e.pointerId) return;
  if (raw.finger) raw.finger = [e.clientX, e.clientY];
  const between = e.getCoalescedEvents?.() ?? []; // may be empty
  for (const m of between.length ? between : [e]) stitch(m);
});
function stitch(e) {
  const p = tileAt(e), from = raw.at(-1);
  if (!from) { if (!inCloth(bare, p)) raw.push(p); return; }
  const to = clearPath(bare, from, p), d = Math.hypot(to[0] - from[0], to[1] - from[1]), room = bare.thread - used();
  if (d < 0.12 || rawCost >= room) return;
  const at = (k) => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
  let k = 1, c = cost([...raw, to]);
  if (c > room) { // snapping to a peg or cloth can cost more than the finger moved: go only as far as the spool reaches
    let lo = 0, hi = 1;
    for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (cost([...raw, at(mid)]) > room) hi = mid; else lo = mid; }
    if (lo * d < 0.05) return;
    k = lo; c = cost([...raw, at(k)]);
  }
  const before = rawCost;
  raw.push(at(k)); rawCost = c;
  if (Math.floor(c) > Math.floor(before)) play.stitch();
  gauge();
}
function release(e) {
  held.delete(e.pointerId);
  wake(); // some phones only allow sound on the way up
  if (raw?.id !== e.pointerId) return;
  if (lengthOf(raw) > 0.8) lines.push(sew(bare, raw, reach));
  raw = null; rawCost = 0; rethread();
}
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, release);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return mode === 'run' || mode === 'won' ? backToSewing() : show(mode === 'sew' ? 'menu' : 'title');
  if (mode === 'sew' && (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey)))) return undo();
  if (e.code !== 'Space' && e.key !== 'ArrowUp') return;
  if (e.target.tagName === 'BUTTON') return; // let the focused button have it
  e.preventDefault();
  if (e.repeat) return;
  if (mode === 'sew') go(); else if (mode === 'menu' || mode === 'title') { wake(); open(firstOpen()); } else press(e.code); // Space and Up are two keys
});
window.addEventListener('keyup', (e) => held.delete(e.code));
const pause = () => { held.clear(); if (mode === 'run') paused = true; };
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('popstate', () => { if (mode !== 'title') show(mode === 'menu' ? 'title' : 'menu'); });
for (const type of ['contextmenu', 'touchstart']) canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });

function undo() { if (lines.pop()) { play.snip(); rethread(); } }
const firstOpen = () => Math.max(0, LEVELS.findIndex((l) => !saved.best[l.name]));
function setMute(on) {
  mute(on); saved.muted = on; save();
  for (const id of ['mute', 'mute2']) { $(id).setAttribute('aria-pressed', on); $(id).classList.toggle('off', on); }
}
const on = (id, act) => { $(id).onclick = (e) => { e.currentTarget.blur(); wake(); act(); }; };
on('go', go); on('undo', undo); on('sew', backToSewing); on('again', backToSewing); on('next', next);
on('home', () => show('menu')); on('mute', () => setMute(!sound.muted)); on('mute2', () => setMute(!sound.muted));
on('back', () => show('title')); on('to-levels', () => show('menu')); on('start', () => open(firstOpen())); on('daily', playDaily);

// Today's daily is made from the date (src/generate.js) and kept for the day. If that fails, a known level, flipped.
let making = false;
function playDaily() {
  const day = today(), kept = saved.made?.day === day && saved.made.level;
  if (kept) return open(-1, kept);
  if (making) return;
  making = true; $('daily').disabled = true; $('daily').textContent = "Sewing today's daily…";
  const done = (level) => {
    making = false; $('daily').disabled = false; dailyLabel();
    if (level) { saved.made = { day, level }; save(); open(-1, level); }
    else open(dailyIndex(day), dailyLevel(dailyIndex(day)));
  };
  try {
    const worker = new Worker(new URL('./daily-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { worker.terminate(); done(e.data); };
    worker.onerror = () => { worker.terminate(); done(null); };
    worker.postMessage(day);
  } catch { done(null); }
}

// ---- size and camera
function resize() {
  if (innerWidth > innerHeight !== W > H) pause(); // the phone was turned
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  const css = getComputedStyle(document.documentElement);
  for (const side in inset) inset[side] = parseFloat(css.getPropertyValue(`--${side}`)) || 0;
  for (const c of [canvas, confetti]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  cam = null; title = null;
  if (bare) scenery();
}
const inset = { t: 0, r: 0, b: 0, l: 0 }; // notch and home bar
function room() { // the part of the screen the buttons leave free
  const { t, r, b, l } = inset;
  if (H < 480) { const x = Math.max(8, l) + 56; return { x, y: 6, w: W - x - Math.max(8, r) - 124, h: H - 12 }; }
  const y = Math.max(7, t) + 55;
  return { x: 6, y, w: W - 12, h: H - y - Math.max(12, b) - 92 };
}
const fit = () => { const r = room(); return Math.min(r.w / bare.w, r.h / bare.h); };
const runScale = () => (fit() >= 20 ? fit() : Math.max(fit(), Math.min(40, W / 14, H / 10))); // zoom in only on small tiles
function scenery() {
  stageUnit = Math.round(Math.min(runScale() * dpr, 96, Math.sqrt(9e6 / ((bare.w + 2) * (bare.h + 2)))));
  stage = makeStage(bare, stageUnit); backdrop = makeBackdrop(bare, Math.max(0, index), W, H);
}
function view() { // where the camera wants to be
  const r = room(), scale = mode === 'sew' ? fit() : runScale(), whole = scale === fit(); // whole level in view
  let x = bare.w / 2, y = bare.h / 2;
  if (!whole && s) {
    const wide = W / scale, tall = H / scale;
    const under = H < 480 ? r.x / scale : 0; // room at the start for the buttons on the left edge
    if (wide < bare.w) x = Math.max(wide / 2 - under, Math.min(bare.w - wide / 2 + inset.r / scale, s.x + s.dir * wide * 0.2));
    if (tall < bare.h + 3) y = Math.max(tall / 2 - 1.5, Math.min(bare.h + 1.5 - tall / 2, s.y - 1));
  }
  const to = { x, y, scale, sx: r.x + r.w / 2, sy: r.y + r.h / 2 };
  if (!whole) { to.sx = W / 2; to.sy = H / 2; }
  return to;
}
function aim(dt) {
  const to = view();
  if (!cam) cam = to;
  else for (const k in to) cam[k] += (to[k] - cam[k]) * (1 - Math.exp(-dt * (mode === 'sew' ? 9 : k === 'x' ? 4 : 6)));
}

// ---- the clock
function fluff(n, color) {
  for (let i = 0; i < n; i++) lint.push({ x: s.x, y: s.y + 0.3, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 5, life: 0.5, color });
}
function events(ev) {
  if (ev & EV.JUMP) { play.jump(); hero.squash = -0.18; fluff(3, '#fff3d6'); }
  if (ev & EV.WALLJUMP) { play.wallJump(); hero.squash = -0.18; fluff(4, '#fff3d6'); }
  if (ev & EV.BOUNCE) { play.bounce(); hero.squash = 0.3; fluff(5, '#ff9db2'); }
  if (ev & EV.LAND) { play.land(); hero.squash = 0.2; fluff(2, '#fff3d6'); }
  if (ev & EV.TURN) play.turn();
  if (ev & EV.GRAB) { play.grab(); hero.squash = 0.15; }
  if (ev & EV.SNIP) { play.snip(); hero.squash = -0.15; fluff(5, '#ff9db2'); }
  if (ev & EV.TENSE) { play.tense(FEEL.pullCharge); tell('pull', 'Hold to draw the thread down. The deeper, the higher it flings you', null); }
  if (ev & EV.PULL) { play.pull(prev.seg.len); hero.squash = -0.25; fluff(5, '#ff9db2'); pluck = { from: prev.seg.from, to: prev.seg.to, t: 0 }; }
  if (ev & EV.STAR) { play.star(); fluff(8, '#ffe07a'); }
  if (ev & EV.DIE) { tell('sew', 'Want a different path? Tap Sew (or Esc) to change your thread, then Go', 'sew'); play.die(); fluff(14, '#f6bd3a'); marks = [...marks.slice(-11), [s.x, Math.min(s.y, bare.h - 1)]]; deadFor = 0; }
  if (ev & EV.WIN) {
    fluff(16, '#ffe9a8'); wonAt = performance.now();
    if (chapterEnd()) { play.fanfare(); party = makeParty(W, H, `Chapter ${bare.chapter + 1} done!`, CHAPTERS[bare.chapter]); }
    else play.win();
    if (bare.daily) {
      const day = bare.day, was = saved.daily;
      if (s.got === 7 && was.day !== day) saved.daily = { day, streak: day - was.day === 1 ? was.streak + 1 : 1 };
    } else {
      const best = saved.best[bare.name];
      saved.best[bare.name] = { t: Math.min(s.t, best?.t ?? Infinity), thread: Math.min(used(), best?.thread ?? Infinity), stars: Math.max(count(s.got), best?.stars ?? 0) };
    }
    save(); show('won');
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (mode === 'run' && !paused) {
    if (s.status === 'dead') { deadFor += dt; if (deadFor > RESPAWN) { tries++; spawn(); } }
    else for (clock += dt; clock >= 1 / HZ && s.status === 'run'; clock -= 1 / HZ) {
      Object.assign(prev, s); step(L, s, held.size > 0);
      if (s.ev) events(s.ev);
      if (s.wall && !L.pull && !saved.told.wall) tell('wall', 'Touching a wall in the air? Press to jump off it');
      hero.angle += (s.x - prev.x) / 0.42 * Math.hypot(1, s.slope);
      if (s.t % 5 === 0) tail = [...tail.slice(-11), [s.x, s.y + 0.34]];
    }
    $('time').textContent = `${seconds(s.t)} s`;
  }
  if (bare && mode !== 'menu' && mode !== 'title') {
    aim(dt);
    hero.squash *= Math.exp(-dt * 12);
    if (pluck) pluck.t += dt;
    $('stars').textContent = starRow(count(s?.got ?? 0));
    lint = lint.filter((p) => (p.life -= dt) > 0);
    for (const p of lint) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 14 * dt; }
    const k = clock * HZ, at = s || { ...bare.start, slope: 0, status: 'run' };
    const x = s ? prev.x + (s.x - prev.x) * k : at.x, y = s ? prev.y + (s.y - prev.y) * k : at.y;
    draw(g, {
      L: bare, W, H, dpr, cam, backdrop, stage, stageUnit, lines, raw, marks, tail, lint,
      cut: s?.cut ?? 0, got: s?.got ?? 0, swing: s?.swing ?? -1, pluck, now: now / 1000,
      chalk: bare.chalk && !lines.length && !raw ? bare.sample : null,
      bend: s?.charge && s.seg ? { from: s.seg.from, to: s.seg.to, x, y: y + 0.36, depth: pullDepth(s.seg, x) * s.charge } : null,
      hero: at.status === 'dead' ? null : { x, y: y + (s?.charge && s.seg ? pullDepth(s.seg, x) * s.charge : 0), slope: at.slope, angle: hero.angle, squash: hero.squash },
    });
  }
  if (mode === 'title' || mode === 'menu') { // the levels sit on the title's meadow too
    title ??= makeTitle(W, H);
    const { labelBottom } = drawTitle(g, title, W, H, dpr, dt, mode === 'title'), at = Math.round(labelBottom * title.u);
    if (at && at !== labelAt) { labelAt = at; document.documentElement.style.setProperty('--label', `${at}px`); }
  }
  if (raw?.finger) drawLoupe(g, ...raw.finger, W, H, dpr);
  if (party && !drawParty(pg, party, W, H, dpr, dt)) { pg.clearRect(0, 0, confetti.width, confetti.height); party = null; }
  $('paused').hidden = !(mode === 'run' && paused);
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize(); setMute(saved.muted); show('title'); requestAnimationFrame(frame);
