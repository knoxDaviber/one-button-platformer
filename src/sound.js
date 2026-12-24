// Small sounds made on the spot. Nothing plays before the first press: browsers require that.
let ctx = null;
export const sound = { muted: false };

export function wake() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
}

function note(from, to, length, type = 'triangle', volume = 0.12, wait = 0) {
  if (!ctx || sound.muted) return;
  const at = ctx.currentTime + wait, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at); osc.stop(at + length);
}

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
  pull: (length) => { const f = 700 / (1 + length * 0.16); note(f, f * 0.995, 0.7, 'triangle', 0.18); note(f * 2, f * 2, 0.35, 'sine', 0.07); }, // longer is lower
  die: () => { note(300, 70, 0.3, 'triangle', 0.16); note(700, 200, 0.08, 'square', 0.03); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, f, 0.35, 'triangle', 0.12, i * 0.09)),
};
