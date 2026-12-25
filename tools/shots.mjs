// Screenshots of every screen that matters, for the art judge (docs/art-judge.md).
// Needs Firefox and the game served locally. Use: node tools/shots.mjs http://127.0.0.1:PORT/ shots
// Drives headless Firefox over WebDriver BiDi with Node's own WebSocket: no dependencies.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url = 'http://127.0.0.1:8000/', out = 'shots'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const port = 40000 + Math.floor(Math.random() * 20000), profile = mkdtempSync(join(tmpdir(), 'shots-'));
const ff = spawn('firefox', ['--headless', '--no-remote', '--profile', profile, `--remote-debugging-port=${port}`], { stdio: 'ignore' });
let ws, id = 0;
const wait = new Map(), logs = [];
for (let i = 0; i < 60 && !ws; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try { const w = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((ok, no) => { w.onopen = ok; w.onerror = no; }); ws = w; } catch { /* not up yet */ }
}
if (!ws) { ff.kill(); throw new Error('Firefox did not start'); }
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'log.entryAdded') logs.push(`${d.params.level}: ${d.params.text}`);
};
const send = (method, params = {}) => new Promise((ok) => { const n = ++id; wait.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
await send('session.new', { capabilities: {} });
await send('session.subscribe', { events: ['log.entryAdded'] });
const context = (await send('browsingContext.getTree')).result.contexts[0].context;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (expression) => (await send('script.evaluate', { expression, target: { context }, awaitPromise: true })).result?.result?.value;
const size = (width, height) => send('browsingContext.setViewport', { context, viewport: { width, height } });
const shot = async (name) => { const r = await send('browsingContext.captureScreenshot', { context }); writeFileSync(join(out, `${name}.png`), Buffer.from(r.result.data, 'base64')); console.log('  ', name); };
const fresh = async (w, h, played) => {
  await send('browsingContext.navigate', { context, url: 'about:blank', wait: 'complete' }); await size(w, h);
  await send('browsingContext.navigate', { context, url: `${url}?${Date.now()}`, wait: 'complete' });
  await js(`localStorage.setItem('loose-button', JSON.stringify(${played ? '{ best: { "First stitch": { t: 400, thread: 6, stars: 3 } }, told: { sew: 1, wall: 1 } }' : '{}'})); location.reload(); 1`);
  await sleep(900);
  await js(`Element.prototype.setPointerCapture = () => {}; 1`);
};
// Sews a level's own sample, the way a finger would: pointer events on the canvas, in tile coordinates.
const sewSample = (i) => js(`(async () => {
  const { LEVELS } = await import('./src/levels.js'), lv = LEVELS[${i}], w = lv.map[0].length, h = lv.map.length;
  const W = innerWidth, H = innerHeight, r = H < 480 ? { x: 64, y: 6, w: W - 196, h: H - 12 } : { x: 6, y: 62, w: W - 12, h: H - 166 }, k = Math.min(r.w / w, r.h / h);
  const at = ([x, y]) => [(x - w / 2) * k + r.x + r.w / 2, (y - h / 2) * k + r.y + r.h / 2], c = document.getElementById('game');
  const ev = (t, p) => { const [x, y] = at(p); c.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, isPrimary: true })); };
  const lines = (lv.stages ? lv.sample.slice(0, lv.stages[0]) : lv.sample);
  for (const line of lines) { ev('pointerdown', line[0]); for (let i = 1; i < line.length; i++) for (let s = 1; s <= 20; s++) ev('pointermove', [0, 1].map((d) => line[i - 1][d] + (line[i][d] - line[i - 1][d]) * s / 20)); ev('pointerup', line.at(-1)); }
  return 1; })()`);
const open = async (i) => { await js(`document.getElementById('to-levels').click(); document.querySelectorAll('#levels button')[${i}].click(); 1`); await sleep(500); };
const closeCard = () => js(`document.getElementById('intro-ok').click(); 1`);

try {
  console.log('title and menus');
  await fresh(1280, 720, false); await sleep(800); await shot('01-title-new-player');
  await fresh(1280, 720, true); await sleep(800); await shot('02-title-returning');
  await js(`document.getElementById('to-levels').click(); 1`); await sleep(400); await shot('03-levels');
  await fresh(780, 360, false); await sleep(800); await shot('04-title-phone-sideways');
  await fresh(390, 780, false); await sleep(800); await shot('05-title-phone-upright');

  console.log('a level from every chapter: the chapter card, sewn, rolling');
  await fresh(1280, 720, true);
  const { firsts, names } = JSON.parse(await js(`(async () => { const { LEVELS, CHAPTERS } = await import('./src/levels.js');
    return JSON.stringify({ firsts: CHAPTERS.map((_, c) => LEVELS.findIndex((l) => l.chapter === c)).concat(LEVELS.length - 1), names: CHAPTERS }); })()`));
  for (const [n, i] of firsts.entries()) {
    const tag = `${String(10 + n * 3).padStart(2, '0')}-ch${Math.min(n, names.length - 1) + 1}${n === names.length ? '-finale' : ''}`;
    await open(i);
    if (n < names.length) { await shot(`${tag}a-chapter-card`); await closeCard(); }
    await sewSample(i); await sleep(200); await shot(`${tag}b-sewn`);
    await js(`document.getElementById('go').click(); 1`); await sleep(1300); await shot(`${tag}c-rolling`);
    await js(`document.getElementById('home').click(); 1`); await sleep(200);
  }

  console.log('dying, winning, a phone in play');
  await fresh(1280, 720, true); await open(0); await closeCard();
  await js(`document.getElementById('go').click(); 1`); await sleep(1250); await shot('40-death');
  await sleep(500); await shot('41-death-hint');
  for (const press of [2650, 2550, 2750, 2450, 2850]) { // headless timing wobbles: try a few press moments until one wins
    await js(`document.getElementById('home').click(); 1`); await open(0); await closeCard(); await sewSample(0);
    await js(`document.getElementById('go').click(); 1`);
    await sleep(press); await js(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' })); 1`);
    await sleep(300); await js(`window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' })); 1`);
    await sleep(3650 - press - 300); await shot('42-reaching-the-basket');
    await sleep(1500);
    if (await js(`document.body.dataset.mode`) === 'won') break;
  }
await shot('43-won-card');
  await fresh(780, 360, true); await open(9); await closeCard(); await sewSample(9); await sleep(200); await shot('44-phone-sewn');
  await js(`document.getElementById('go').click(); 1`); await sleep(1300); await shot('45-phone-rolling');
} finally {
  console.log('console:', logs.length ? logs.join('\n') : 'clean');
  ws.close(); ff.kill();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500);
}
