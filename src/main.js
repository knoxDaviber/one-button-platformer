// Ties it together: sew first, then roll. Holds the screens, the input, the camera and the clock.
import { HZ, RESPAWN } from './config.js';
import { LEVELS, CHAPTERS } from './levels.js';
import { dailyLevel, dailyIndex, today } from './daily.js';
import { parse, withThread, newState, step, EV } from './physics.js';
import { sew, lengthOf, inCloth } from './thread.js';
import { makeBackdrop, makeStage, draw, THEMES } from './render.js';
import { sound, play, wake } from './sound.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game'), g = canvas.getContext('2d');
const STORE = 'loose-button';
const saved = { best: {}, daily: { day: 0, streak: 0 }, muted: false, ...read() };
function read() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
function save() { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode: play on without saving */ } }

let mode = 'menu';           // menu, sew, run, won
let index = 0, bare, L;      // the level's place in the list, then the level without and with your thread
let lines = [], raw = null, tries = 0, marks = [];
let s, prev, held = new Set(), paused = false, deadFor = 0, clock = 0, last = 0;
let W, H, dpr, stage, stageUnit, backdrop, cam = null, hero = { angle: 0, squash: 0 }, tail = [], lint = [], pluck = null;

const used = () => lines.reduce((sum, l) => sum + lengthOf(l), 0);
const left = () => bare.thread - used() - (raw ? lengthOf(raw) : 0);
const seconds = (t) => (t / HZ).toFixed(1);

// ---- screens
function show(next) {
  mode = next;
  document.body.dataset.mode = mode;
  raw = null; held.clear();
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
        b.onclick = () => open(i);
        row.append(b);
      });
      return [head, row];
    }));
    const { day, streak } = saved.daily, gap = today() - day;
    $('daily').textContent = gap === 0 ? `Today is done. ${streak} in a row` : gap === 1 && streak ? `Daily, ${streak} in a row` : 'Daily';
  }
  if (mode === 'won') {
    const best = saved.best[bare.name], end = bare.daily || index === LEVELS.length - 1;
    $('won-title').textContent = bare.daily && s.got !== 7 ? 'Almost' : bare.home ? 'Sewn back on' : 'Buttoned up';
    $('won-stars').textContent = starRow(count(s.got));
    $('won-stats').textContent = `${seconds(s.t)} s with ${used().toFixed(1)} thread, ${tries} ${tries === 1 ? 'try' : 'tries'}`;
    $('won-best').textContent = !bare.daily ? `Best: ${seconds(best.t)} s, ${best.thread.toFixed(1)} thread`
      : s.got === 7 ? `Daily done. ${saved.daily.streak} in a row` : 'The daily needs all three stars';
    $('next').textContent = end ? 'All levels' : 'Next';
  }
  gauge();
}

const number = (i) => i + 1 - LEVELS.findIndex((l) => l.chapter === LEVELS[i].chapter);
const count = (bits) => (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1);
const starRow = (n = 0) => '★'.repeat(n) + '☆'.repeat(3 - n);

function open(i, daily) {
  index = i; bare = parse(daily ? dailyLevel(i) : LEVELS[i]);
  lines = []; tries = 0; marks = []; s = null; tail = []; lint = []; cam = null;
  $('name').textContent = daily ? `Daily: ${bare.name}` : `${number(i)}. ${bare.name}`;
  document.body.style.background = THEMES[bare.theme].hem;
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
    : bare.pull ? 'Sew a path. While rolling, press to pull the thread'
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

const tileAt = (e) => [(e.clientX - cam.sx) / cam.scale + cam.x, (e.clientY - cam.sy) / cam.scale + cam.y];
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (mode !== 'sew') return press(e.pointerId);
  wake();
  if (raw || !cam) return;
  canvas.setPointerCapture(e.pointerId);
  raw = []; raw.id = e.pointerId; stitch(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (raw?.id !== e.pointerId) return;
  const between = e.getCoalescedEvents?.() ?? []; // may be empty
  for (const m of between.length ? between : [e]) stitch(m);
});
function stitch(e) {
  let p = tileAt(e);
  const from = raw.at(-1);
  if (inCloth(bare, p)) { // sew right up to the edge of the cloth
    if (!from) return;
    let free = from;
    for (let i = 0; i < 8; i++) { const mid = [(free[0] + p[0]) / 2, (free[1] + p[1]) / 2]; if (inCloth(bare, mid)) p = mid; else free = mid; }
    p = free;
  }
  if (from) {
    const d = Math.hypot(p[0] - from[0], p[1] - from[1]), rest = left();
    if (d < 0.12 || rest <= 0) return;
    const k = Math.min(1, rest / d);
    raw.push([from[0] + (p[0] - from[0]) * k, from[1] + (p[1] - from[1]) * k]);
    if (Math.floor(lengthOf(raw)) > Math.floor(lengthOf(raw) - d)) play.stitch();
  } else raw.push(p);
  gauge();
}
function release(e) {
  held.delete(e.pointerId);
  if (raw?.id !== e.pointerId) return;
  if (lengthOf(raw) > 0.8) lines.push(sew(bare, raw));
  raw = null; rethread();
}
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, release);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return mode === 'run' || mode === 'won' ? backToSewing() : show('menu');
  if (mode === 'sew' && (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey)))) return undo();
  if (e.code !== 'Space' && e.key !== 'ArrowUp') return;
  if (e.target.tagName === 'BUTTON') return; // let the focused button have it
  e.preventDefault();
  if (e.repeat) return;
  if (mode === 'sew') go(); else if (mode === 'menu') open(firstOpen()); else press('key');
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space' || e.key === 'ArrowUp') held.delete('key'); });
const pause = () => { held.clear(); if (mode === 'run') paused = true; };
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
for (const type of ['contextmenu', 'touchstart']) canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });

function undo() { if (lines.pop()) { play.snip(); rethread(); } }
const firstOpen = () => Math.max(0, LEVELS.findIndex((l) => !saved.best[l.name]));
function setMute(on) {
  sound.muted = saved.muted = on; save();
  $('mute').setAttribute('aria-pressed', on); $('mute').classList.toggle('off', on);
}
const on = (id, act) => { $(id).onclick = (e) => { e.currentTarget.blur(); wake(); act(); }; };
on('go', go); on('undo', undo); on('sew', backToSewing); on('again', backToSewing); on('next', next);
on('home', () => show('menu')); on('mute', () => setMute(!sound.muted)); on('start', () => open(firstOpen())); on('daily', () => open(dailyIndex(today()), true));

// ---- size and camera
function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 3);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  cam = null;
  if (bare) scenery();
}
function room() { // the part of the screen the buttons leave free
  return H < 480 ? { x: 64, y: 6, w: W - 64 - 132, h: H - 12 } : { x: 6, y: 62, w: W - 12, h: H - 62 - 104 };
}
const fit = () => { const r = room(); return Math.min(r.w / bare.w, r.h / bare.h); };
const runScale = () => (fit() >= 20 ? fit() : Math.max(fit(), Math.min(40, W / 14, H / 10))); // zoom in only on small tiles
function scenery() {
  stageUnit = Math.round(Math.min(runScale() * dpr, 96, Math.sqrt(9e6 / ((bare.w + 2) * (bare.h + 2)))));
  stage = makeStage(bare, stageUnit); backdrop = makeBackdrop(bare, index, W, H);
}
function aim(dt) {
  const r = room(), scale = mode === 'sew' ? fit() : runScale(), whole = scale === fit(); // whole level in view
  let x = bare.w / 2, y = bare.h / 2;
  if (!whole && s) {
    const wide = W / scale, tall = H / scale;
    if (wide < bare.w) x = Math.max(wide / 2, Math.min(bare.w - wide / 2, s.x + s.dir * wide * 0.2));
    if (tall < bare.h + 3) y = Math.max(tall / 2 - 1.5, Math.min(bare.h + 1.5 - tall / 2, s.y - 1));
  }
  const to = { x, y, scale, sx: r.x + r.w / 2, sy: r.y + r.h / 2 };
  if (!whole) { to.sx = W / 2; to.sy = H / 2; }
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
  if (ev & EV.PULL) { play.pull(prev.seg.to - prev.seg.from); hero.squash = -0.25; fluff(5, '#ff9db2'); pluck = { from: prev.seg.from, to: prev.seg.to, t: 0 }; }
  if (ev & EV.STAR) { play.star(); fluff(8, '#ffe07a'); }
  if (ev & EV.DIE) { play.die(); fluff(14, '#f6bd3a'); marks = [...marks.slice(-11), [s.x, Math.min(s.y, bare.h - 1)]]; deadFor = 0; }
  if (ev & EV.WIN) {
    play.win(); fluff(16, '#ffe9a8'); wonAt = performance.now();
    if (bare.daily) {
      const day = today(), was = saved.daily;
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
      hero.angle += (s.x - prev.x) / 0.42 * Math.hypot(1, s.slope);
      if (s.t % 5 === 0) tail = [...tail.slice(-11), [s.x, s.y + 0.34]];
    }
    $('time').textContent = `${seconds(s.t)} s`;
  }
  if (bare && mode !== 'menu') {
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
      hero: at.status === 'dead' ? null : { x, y, slope: at.slope, angle: hero.angle, squash: hero.squash },
    });
  }
  $('paused').hidden = !(mode === 'run' && paused);
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize(); setMute(saved.muted); show('menu'); requestAnimationFrame(frame);
