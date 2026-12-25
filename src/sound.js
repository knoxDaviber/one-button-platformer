// Small sounds and a quiet tune per chapter, all made on the spot. Nothing plays before the first press: browsers require that.
let ctx = null, bus = null, band = null; // bus: everything; band: the music, so it can duck under a fanfare
export const sound = { muted: false };

export function wake() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    bus = ctx.createGain(); bus.connect(ctx.destination);
    band = ctx.createGain(); band.connect(bus);
    mute(sound.muted);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {}); // iPhones also say 'interrupted', after a call
}

export function mute(on) {
  sound.muted = on;
  if (bus) bus.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.02);
}

function note(from, to, length, type = 'triangle', volume = 0.12, wait = 0, out = bus) {
  if (!ctx || sound.muted) return;
  const at = ctx.currentTime + wait, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at); osc.stop(at + length);
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export const play = {
  jump: () => note(330, 620, 0.12),
  wallJump: () => note(420, 760, 0.12),
  land: () => note(150, 90, 0.07, 'sine', 0.16),
  turn: () => note(240, 180, 0.07, 'sine', 0.12),
  bounce: () => { note(180, 720, 0.28, 'sine', 0.2); note(260, 900, 0.2, 'triangle', 0.06, 0.04); },
  stitch: () => note(900, 700, 0.04, 'triangle', 0.05),
  snip: () => { note(1400, 500, 0.05, 'square', 0.04); note(1100, 300, 0.06, 'square', 0.04, 0.06); },
  grab: () => note(200, 280, 0.12, 'sine', 0.16),
  star: () => { note(1175, 1175, 0.12, 'triangle', 0.08); note(1760, 1760, 0.3, 'triangle', 0.08, 0.07); },
  tense: (time) => { note(160, 330, time, 'sawtooth', 0.025); note(320, 660, time, 'sine', 0.05); }, // the thread drawn tight
  pull: (length) => { const f = 700 / (1 + length * 0.16); note(f, f * 0.995, 0.7, 'triangle', 0.18); note(f * 2, f * 2, 0.35, 'sine', 0.07); }, // longer is lower
  pocket: () => { note(500, 180, 0.12, 'sine', 0.14); note(260, 640, 0.14, 'sine', 0.1, 0.1); }, // in... and out
  zip: () => { for (let i = 0; i < 7; i++) note(700 + i * 90, 600 + i * 90, 0.025, 'square', 0.025, i * 0.03); },
  spool: () => [659, 784, 988].forEach((f, i) => note(f, f, 0.22, 'triangle', 0.1, i * 0.07)),
  die: () => { note(300, 70, 0.3, 'triangle', 0.16); note(700, 200, 0.08, 'square', 0.03); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, f, 0.35, 'triangle', 0.12, i * 0.09)),
  fanfare: () => { // a chapter is done: a little march up, a held chord and a twinkle on top
    if (!ctx) return;
    const t = ctx.currentTime;
    band.gain.cancelScheduledValues(t); band.gain.setTargetAtTime(0.15, t, 0.05); band.gain.setTargetAtTime(1, t + 3.2, 0.4);
    [[72, 0], [76, 0.13], [79, 0.26], [84, 0.39], [79, 0.6], [84, 0.73]].forEach(([m, at]) => note(hz(m), hz(m), 0.22, 'triangle', 0.12, at));
    for (const m of [72, 76, 79, 84, 88]) note(hz(m), hz(m) * 1.003, 1.6, 'triangle', 0.06, 0.95);
    note(hz(48), hz(48), 1.6, 'sine', 0.18, 0.95);
    [88, 91, 96, 100].forEach((m, i) => note(hz(m), hz(m), 0.4, 'sine', 0.04, 1.15 + i * 0.12));
  },
};

// ---- the tunes. One group per eighth note: a number is semitones above the part's root,
// '-' holds the note before, '.' is quiet. '|' only splits bars to make them readable.
const TUNES = [
  { // the sewing table: a music box waltz in C
    bpm: 100, parts: [
      { root: 72, voice: 'box', notes: '0 - 4 - 7 - | 12 - - - 11 - | 9 - 7 - 4 - | 5 - - - . . | 4 - 5 - 7 - | 9 - 7 - 4 - | 2 - 4 - 2 - | 0 - - - . .' },
      { root: 48, voice: 'bass', notes: '0 . 7 . 12 . | 0 . 7 . 12 . | 5 . 9 . 12 . | 5 . 9 . 12 . | 0 . 7 . 12 . | 5 . 9 . 12 . | 7 . 11 . 14 . | 0 . 7 . 12 .' },
    ],
  },
  { // the barn: a hoedown on a little banjo in G
    bpm: 118, parts: [
      { root: 67, voice: 'pluck', notes: '0 2 4 - 7 - 4 2 | 0 - 0 - -5 - . . | 5 4 2 - 4 - 2 0 | 2 - - - . . . . | 0 2 4 - 7 - 9 7 | 12 - 9 - 7 - 4 - | 5 4 2 - 4 2 -1 2 | 0 - - - . . . .' },
      { root: 43, voice: 'bass', notes: '0 . 7 . 0 . 7 . | 0 . 7 . 0 . 7 . | 5 . 12 . 5 . 12 . | 7 . 14 . 7 . 14 . | 0 . 7 . 0 . 7 . | 5 . 12 . 5 . 12 . | 5 . 12 . 7 . 14 . | 0 . 7 . 0 . 7 .' },
      { root: 79, voice: 'tick', notes: '. 0 . 0 . 0 . 0' },
    ],
  },
  { // the music room: a slow harp in F
    bpm: 80, parts: [
      { root: 65, voice: 'harp', notes: '0 4 7 12 16 12 7 4 | -3 0 4 9 12 9 4 0 | -7 -3 0 5 9 5 0 -3 | -5 -1 2 7 11 7 2 -1' },
      { root: 77, voice: 'box', notes: '0 - - - 2 - 0 - | -3 - - - - - . . | -3 - - - -7 - - - | -5 - - - - - . .' },
      { root: 41, voice: 'bass', notes: '0 - - - - - - - | -3 - - - - - - - | -7 - - - - - - - | -5 - - - - - - -' },
    ],
  },
  { // the attic: a dusty lullaby in D minor
    bpm: 88, parts: [
      { root: 62, voice: 'harp', notes: '0 - 3 - 7 - | 5 - 3 - 2 - | 0 - 3 - 7 - | 10 - - - . . | 8 - 7 - 5 - | 3 - 5 - 7 - | 5 - 3 - 2 - | 0 - - - . .' },
      { root: 38, voice: 'bass', notes: '0 . 7 . 12 . | -2 . 5 . 10 . | 0 . 7 . 12 . | -4 . 3 . 8 . | -2 . 5 . 10 . | -4 . 3 . 8 . | -5 . 2 . 7 . | 0 . 7 . 12 .' },
    ],
  },
  { // the garden: a sunny stroll in A, with a bird
    bpm: 112, parts: [
      { root: 69, voice: 'flute', notes: '0 - 4 - 7 - 9 7 | 4 - 2 - 0 - . . | 2 - 4 - 5 - 4 2 | 4 - - - . . . . | 0 - 4 - 7 - 12 - | 11 - 9 - 7 - 4 - | 5 - 4 - 2 - -1 - | 0 - - - . . . .' },
      { root: 45, voice: 'bass', notes: '0 . 7 . 4 . 7 . | 0 . 7 . 4 . 7 . | 5 . 9 . 12 . 9 . | 7 . 11 . 14 . 11 . | 0 . 7 . 4 . 7 . | 5 . 9 . 12 . 9 . | 2 . 5 . 9 . 5 . | 0 . 7 . 12 . 7 .' },
      { root: 88, voice: 'chirp', notes: '. . . . . . 0 4 . . . . . . . . | . . . . . . . . . . 7 4 0 . . .' },
    ],
  },
  { // the wardrobe: a little march home in C
    bpm: 124, parts: [
      { root: 72, voice: 'box', notes: '0 - 4 - 7 - 12 - | 11 - 7 - 9 - - - | 5 - 9 - 12 - 9 - | 7 - - - . . . . | 0 - 4 - 7 - 12 - | 14 - 12 - 11 - 9 - | 7 - 5 - 4 - 2 - | 0 - - - . . . .' },
      { root: 48, voice: 'pluck', notes: '0 . 7 . 0 . 7 . | 7 . 2 . 7 . 2 . | 5 . 0 . 5 . 0 . | 7 . 2 . 7 . 2 . | 0 . 7 . 0 . 7 . | 2 . 9 . 7 . 2 . | 5 . 0 . 7 . 2 . | 0 . 7 . 0 . . .' },
      { root: 84, voice: 'tick', notes: '0 . 0 . 0 . 0 .' },
    ],
  },
  { // the coat pocket: a sly, swingy tune in E minor, with hide-and-seek in it
    bpm: 104, parts: [
      { root: 64, voice: 'pluck', notes: '0 . 3 . 7 - 5 3 | 2 . 3 . 5 - . . | 0 . 3 . 7 - 10 7 | 8 - 7 - . . . . | 12 . 10 . 7 - 5 3 | 2 . 3 . 5 - 7 - | 3 - 2 - -2 - 2 - | 0 - - - . . . .' },
      { root: 40, voice: 'bass', notes: '0 . . 7 0 . . 7 | -2 . . 5 -2 . . 5 | 0 . . 7 0 . . 7 | -4 . . 3 -5 . . 2 | 0 . . 7 0 . . 7 | -2 . . 5 -2 . . 5 | -4 . . 3 -5 . . 2 | 0 . . 7 0 . . .' },
      { root: 76, voice: 'tick', notes: '. . 0 . . . 0 .' },
    ],
  },
  { // the quilt: a long, unhurried tune in B flat for long seams
    bpm: 96, parts: [
      { root: 70, voice: 'flute', notes: '0 - - 2 4 - 7 - | 9 - 7 - 4 - - - | 5 - - 4 2 - 0 - | 2 - - - . . . . | 0 - - 2 4 - 7 - | 12 - 11 - 9 - 7 - | 5 - 4 - 2 - 4 - | 0 - - - . . . .' },
      { root: 46, voice: 'bass', notes: '0 . 7 . 12 . 7 . | 5 . 9 . 12 . 9 . | 2 . 5 . 9 . 5 . | 7 . 11 . 14 . 11 . | 0 . 7 . 12 . 7 . | 9 . 4 . 9 . 4 . | 5 . 0 . 7 . 2 . | 0 . 7 . 12 . . .' },
      { root: 82, voice: 'box', notes: '. . . . . . . . | . . . . 12 - - - | . . . . . . . . | . . . . 14 - - - | . . . . . . . . | . . . . 16 - - - | . . . . . . . . | 12 - - - . . . .' },
    ],
  },
];

// Each voice: wave, volume, the longest a note rings in seconds, and an overtone (times the pitch) or 0.
const VOICES = { box: ['sine', 0.05, 0.9, 3], bass: ['sine', 0.07, 0.5, 0], pluck: ['triangle', 0.05, 0.28, 2], flute: ['triangle', 0.04, 0.5, 0], chirp: ['sine', 0.014, 0.07, 0], tick: ['square', 0.006, 0.03, 0], harp: ['triangle', 0.035, 1.3, 2] };

export function parts(tune) {
  return tune.parts.map(({ root, voice, notes }) => {
    const steps = notes.split(/\s+/).filter((t) => t && t !== '|'), events = [];
    steps.forEach((t, i) => {
      if (t === '-') { if (events.at(-1)?.end === i) events.at(-1).end++; }
      else if (t !== '.') events.push({ at: i, end: i + 1, midi: root + Number(t) });
    });
    return { voice: VOICES[voice], length: steps.length, events };
  });
}
export const SONGS = TUNES.map((t) => ({ ...t, parsed: parts(t) }));

let tune = null, eighth = 0, nextAt = 0, timer = 0;

// Starts chapter i's tune, or stops the music with null. The same chapter again keeps it going.
export function music(i) {
  const next = SONGS[i] ?? null;
  if (next === tune) return;
  tune = next; eighth = 0; nextAt = 0;
  clearInterval(timer);
  if (tune) timer = setInterval(schedule, 60);
}

function schedule() { // plans the next quarter second of notes ahead, so the timer's hiccups don't show
  if (!ctx || ctx.state !== 'running' || document.hidden || sound.muted) { nextAt = 0; return; }
  const beat = 60 / tune.bpm / 2;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.08;
  while (nextAt < ctx.currentTime + 0.25) {
    for (const { voice: [wave, volume, ring, over], length, events } of tune.parsed) {
      const step = eighth % length;
      for (const e of events) if (e.at === step) {
        const f = hz(e.midi), last = Math.min(ring, (e.end - e.at) * beat + 0.15), wait = nextAt - ctx.currentTime;
        note(f, f, last, wave, volume, wait, band);
        if (over) note(f * over, f * over, last * 0.4, 'sine', volume * 0.18, wait, band);
      }
    }
    eighth++; nextAt += beat;
  }
}
