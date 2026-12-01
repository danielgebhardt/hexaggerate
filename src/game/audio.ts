/** Synthesised sound effects (WebAudio). No audio files. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let noiseBuf: AudioBuffer | null = null;

export function setSound(on: boolean) {
  enabled = on;
}

/** Must be called from a user gesture at least once (autoplay policies). */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    // gentle limiter so stacked sounds never clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 8;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // iOS also uses a non-standard 'interrupted' state (calls, backgrounding)
  if (ctx.state !== 'running') void ctx.resume();
}

function ready(): AudioContext | null {
  if (!enabled || !ctx || !master) return null;
  return ctx;
}

function tone(
  freq: number,
  dur: number,
  opts: { type?: OscillatorType; to?: number; vol?: number; delay?: number; attack?: number } = {},
) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + (opts.delay ?? 0);
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const v = opts.vol ?? 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + (opts.attack ?? 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, opts: { type?: BiquadFilterType; freq?: number; to?: number; q?: number; vol?: number; delay?: number } = {}) {
  const c = ready();
  if (!c || !noiseBuf) return;
  const t = c.currentTime + (opts.delay ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = opts.type ?? 'bandpass';
  f.frequency.setValueAtTime(opts.freq ?? 1000, t);
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  f.Q.value = opts.q ?? 1;
  const g = c.createGain();
  const v = opts.vol ?? 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

// pentatonic scale for rising chimes
const PENTA = [0, 2, 4, 7, 9];
const note = (step: number, base = 523.25) => base * Math.pow(2, (PENTA[step % 5] + 12 * Math.floor(step / 5)) / 12);

export const sfx = {
  /** A tray stack is picked up. */
  pick() {
    tone(520, 0.07, { to: 380, vol: 0.18, type: 'triangle' });
  },
  /** A stack lands on a cell. */
  drop() {
    tone(260, 0.09, { to: 170, vol: 0.2, type: 'triangle' });
    noise(0.06, { type: 'lowpass', freq: 700, vol: 0.14 });
  },
  /** One tile hops in a pour; n counts up within the pour, so the pitch climbs. */
  hop(n: number) {
    tone(note(n % 10, 392), 0.05, { vol: 0.07, type: 'triangle' });
    noise(0.02, { type: 'highpass', freq: 3000 + (n % 4) * 300, vol: 0.05 });
  },
  /** A run bursts; bigger bursts sound bigger. */
  burst(count: number) {
    const k = Math.min(count - 10, 10);
    noise(0.35, { freq: 500, to: 3200, q: 0.7, vol: 0.26 });
    tone(130, 0.22, { to: 60, vol: 0.3 });
    tone(note(5 + k), 0.4, { vol: 0.14, type: 'triangle', delay: 0.05 });
    tone(note(7 + k), 0.45, { vol: 0.1, type: 'sine', delay: 0.11 });
  },
  /** A burst takes a crack off a cracked stone (`left` cracks remain). */
  crack(left: number) {
    noise(0.12, { type: 'bandpass', freq: 1800 - left * 300, q: 2.5, vol: 0.22 });
    tone(220 + left * 40, 0.07, { to: 120, vol: 0.16, type: 'square' });
  },
  /** A cracked stone breaks: rubble. */
  shatter() {
    noise(0.4, { type: 'lowpass', freq: 1400, to: 200, q: 0.8, vol: 0.32 });
    noise(0.18, { type: 'bandpass', freq: 2600, q: 1.5, vol: 0.16, delay: 0.03 });
    tone(110, 0.25, { to: 50, vol: 0.28 });
  },
  /** A burst takes a layer of ice off a frozen stack. */
  ice(left: number) {
    tone(1760 + left * 220, 0.09, { vol: 0.09, type: 'triangle' });
    noise(0.08, { type: 'highpass', freq: 5000, vol: 0.12 });
  },
  /** A frozen stack thaws: a bright shatter and a falling chime. */
  thaw() {
    noise(0.3, { type: 'highpass', freq: 4000, to: 9000, vol: 0.16 });
    [9, 7, 5].forEach((st, i) => tone(note(st, 523.25), 0.22, { vol: 0.09, type: 'triangle', delay: 0.04 + i * 0.06 }));
  },
  /** A key-colour burst takes a pin out of a lock (`left` pins remain). */
  pin(left: number) {
    tone(1200 + left * 150, 0.05, { vol: 0.12, type: 'square' });
    tone(900, 0.06, { vol: 0.08, type: 'triangle', delay: 0.04 });
  },
  /** A lock springs open: a metallic clack and a rising chime. */
  unlock() {
    noise(0.08, { type: 'bandpass', freq: 3200, q: 3, vol: 0.2 });
    tone(330, 0.08, { vol: 0.16, type: 'square' });
    [4, 7, 9].forEach((st, i) => tone(note(st, 523.25), 0.2, { vol: 0.09, type: 'triangle', delay: 0.06 + i * 0.05 }));
  },
  /** Tiles pour through a portal: a soft whoosh. */
  portal() {
    noise(0.25, { type: 'bandpass', freq: 600, to: 2400, q: 1.2, vol: 0.12 });
    tone(330, 0.25, { to: 660, vol: 0.06, type: 'sine' });
  },
  /** A drop where the stack can't go: it snaps back. */
  bump() {
    tone(150, 0.12, { to: 70, vol: 0.3 });
  },
  undo() {
    tone(480, 0.09, { to: 300, vol: 0.14, type: 'triangle' });
  },
  button() {
    tone(660, 0.05, { vol: 0.12, type: 'triangle' });
  },
  win() {
    [0, 2, 4, 5, 7].forEach((s, i) => tone(note(s, 523.25), 0.45, { vol: 0.15, type: 'triangle', delay: i * 0.09 }));
    noise(0.6, { type: 'highpass', freq: 6000, vol: 0.08, delay: 0.4 });
    tone(note(10, 523.25), 0.8, { vol: 0.12, delay: 0.48 });
  },
  lose() {
    tone(392, 0.22, { vol: 0.16, type: 'triangle' });
    tone(311, 0.32, { vol: 0.16, type: 'triangle', delay: 0.18 });
    tone(233, 0.5, { vol: 0.14, type: 'triangle', delay: 0.4 });
  },
  star(i: number) {
    tone(note(5 + i * 2, 523.25), 0.25, { vol: 0.14, type: 'triangle' });
  },
};
