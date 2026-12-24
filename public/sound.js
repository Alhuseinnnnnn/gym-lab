// Every sound is made here, no audio files. Sound starts with the first touch, as browsers require.
let ctx, out, noise, on = true;
try { on = localStorage.getItem('gymlab-sound') !== 'off'; } catch { /* no storage */ }
export const soundOn = () => on;
export function setSound(v) { on = v; try { localStorage.setItem('gymlab-sound', v ? 'on' : 'off'); } catch { /* no storage */ } }
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  ctx = new C(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function tone(f, to, secs, vol, type = 'sine', at = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + secs); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + secs); o.connect(g).connect(out); o.start(t); o.stop(t + secs);
}
function hiss(filter, from, to, secs, vol, rise = .004, at = 0) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = filter; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + secs); g.gain.setValueAtTime(.0008, t); g.gain.exponentialRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(.0008, t + secs); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .4); s.stop(t + secs);
}
const metal = (base, secs, vol) => [1, 1.51, 2.32, 3.17, 4.86].forEach((m, i) => tone(base * m, base * m * .995, secs / (1 + i * .35), vol / (1 + i), 'sine'));
const KIT = {
  thud: v => { tone(118, 34, .42, .95 * v); hiss('lowpass', 900, 90, .22, .7 * v); metal(265, .26, .05 * v); },
  rattle: v => { tone(150, 60, .07, .35 * v); hiss('bandpass', 1300, 500, .05, .4 * v); },
  whoosh: v => hiss('bandpass', 260, 1100, .5 * (.7 + v * .4), .28, .2),
  clank: v => { metal(610, .5, .16 * v); hiss('highpass', 2600, 3400, .05, .25 * v); tone(140, 60, .12, .4 * v); },
  lock: v => { hiss('highpass', 3000, 2200, .04, .5 * v); metal(420, .3, .15 * v); tone(170, 60, .16, .7 * v, 'sine', .07); hiss('lowpass', 1500, 200, .1, .5 * v, .004, .07); },
  drop: v => hiss('bandpass', 900, 180, .3, .3 * v, .08),
  tick: v => tone(880, 700, .03, .08 * v, 'square')
};
export function play(name, v = 1) { if (on && ctx?.state === 'running') try { KIT[name](v); } catch { /* sound is a bonus */ } }
