// Composes STARFALL's original "midnight cosmic lofi" soundtrack from scratch.
// Everything is synthesised here; no samples or third-party music are used.
//
// The piece is rendered as a perfectly periodic loop: notes and reverb tails
// that ring past the end wrap around to the beginning, and every modulation
// rate completes a whole number of cycles, so the file loops without a seam.
//
// Usage: node scripts/compose-soundtrack.mjs   (needs ffmpeg with libmp3lame on PATH)

import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_MP3 = resolve(root, 'client/public/audio/midnight-lofi.mp3');

const SR = 44100;
const BPM = 72;
const BEAT = 60 / BPM;
const BARS = 48;
const LOOP = BARS * 4 * BEAT; // 160 s
const N = Math.round(LOOP * SR);
const TAU = Math.PI * 2;

// ——— deterministic randomness
let seed = 0x5f3759df;
const rand = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return ((seed >>> 0) % 1e9) / 1e9;
};
const noise = () => rand() * 2 - 1;
const jitter = (s) => (rand() - 0.5) * 2 * s;

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ——— buses (stereo, one loop period long)
const bus = () => ({ L: new Float32Array(N), R: new Float32Array(N) });
const B = {
  keys: bus(), // rhodes
  piano: bus(),
  pad: bus(),
  bass: bus(),
  drums: bus(),
  texture: bus(),
  verbSend: bus(),
  crackle: bus(),
};

/** Adds a mono sample into a bus at an equal-power pan position, wrapping around the loop. */
function put(b, idx, v, pan = 0, send = 0) {
  const i = ((idx % N) + N) % N;
  const a = (pan + 1) * 0.25 * Math.PI;
  const l = Math.cos(a) * v;
  const r = Math.sin(a) * v;
  b.L[i] += l;
  b.R[i] += r;
  if (send) {
    B.verbSend.L[i] += l * send;
    B.verbSend.R[i] += r * send;
  }
}

// ——— filters
class Biquad {
  constructor(type, freq, q = 0.707) {
    const w = (TAU * freq) / SR;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lowpass') {
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
    } else if (type === 'highpass') {
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
    } else {
      b0 = alpha; b1 = 0; b2 = -alpha; // bandpass, constant peak gain
    }
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** Runs a stateful per-sample processor over two loop periods and keeps the second, so its state wraps seamlessly. */
function periodic(input, make) {
  const out = new Float32Array(N);
  const proc = make();
  for (let i = 0; i < 2 * N; i++) {
    const y = proc(input[i % N]);
    if (i >= N) out[i - N] = y;
  }
  return out;
}

// ——— time helpers
const SWING = 0.075; // in beats, applied to off-beat eighths
/** bar is 0-based, beat is 1-based (1 .. 4.99). */
function at(bar, beat, swing = SWING) {
  let b = beat - 1;
  const frac = b - Math.floor(b);
  if (Math.abs(frac - 0.5) < 1e-6) b += swing;
  return (bar * 4 + b) * BEAT;
}
const S = (seconds) => Math.round(seconds * SR);

// ——— instruments

/** Warm FM electric piano with a soft tine bark and stereo tremolo. */
function rhodes(t, midi, dur, vel, pan = 0) {
  const f = midiHz(midi);
  const start = S(t + jitter(0.008));
  const release = 0.5;
  const len = S(dur + release + 1.2);
  const decay = 1.6 + Math.max(0, (60 - midi) / 30) * 1.4;
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    let env = Math.min(1, tt / 0.004) * Math.exp(-tt / decay);
    if (tt > dur) env *= Math.exp(-(tt - dur) / (release * 0.4));
    if (env < 1e-5 && tt > 0.1) break;
    const index = vel * (1.1 * Math.exp(-tt / 0.22) + 0.22);
    const ph = TAU * f * tt;
    let v = Math.sin(ph + index * Math.sin(ph));
    v += 0.18 * Math.sin(2 * ph) * Math.exp(-tt / 0.5);
    v += 0.07 * vel * Math.sin(ph * 6.98) * Math.exp(-tt / 0.025);
    const gt = (start + i) / SR;
    const trem = 1 + 0.1 * Math.sin(TAU * 4.5 * gt); // 720 cycles per loop
    const wob = 0.28 * Math.sin(TAU * 0.25 * gt); // autopan, 40 cycles per loop
    put(B.keys, start + i, v * env * vel * trem * 0.3, Math.max(-1, Math.min(1, pan + wob)), 0.32);
  }
}

/** Soft felt piano: slightly inharmonic partials, gentle hammer, damped release. */
function piano(t, midi, dur, vel, pan = 0.1) {
  const f = midiHz(midi);
  const start = S(t + jitter(0.012));
  const len = S(dur + 3.2);
  const inharm = 0.00035;
  const partials = [];
  for (let n = 1; n <= 9; n++) {
    const fn = f * n * Math.sqrt(1 + inharm * n * n);
    if (fn > 4200) break;
    partials.push({ w: (TAU * fn) / SR, amp: Math.pow(n, -1.45) * (n === 1 ? 1 : 0.55 + 0.45 * vel), tau: (3.2 - midi / 60) / (1 + 0.7 * (n - 1)), ph: rand() * TAU });
  }
  const lp = new Biquad('lowpass', 2600);
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    let v = 0;
    for (const p of partials) v += p.amp * Math.exp(-tt / p.tau) * Math.sin(p.ph + p.w * i);
    let env = Math.min(1, tt / 0.003);
    if (tt > dur) env *= Math.exp(-(tt - dur) / 0.35);
    if (env < 1e-5 && tt > 0.1) break;
    const hammer = tt < 0.02 ? noise() * Math.exp(-tt / 0.004) * 0.15 * vel : 0;
    put(B.piano, start + i, lp.run(v * env + hammer) * vel * 0.26, pan, 0.38);
  }
}

// Wavetables for the pad: a dark and a slightly brighter warm saw.
const TABLE = 4096;
const makeTable = (rolloff) => {
  const tbl = new Float32Array(TABLE + 1);
  for (let i = 0; i <= TABLE; i++) {
    let v = 0;
    for (let n = 1; n <= 10; n++) v += (Math.sin((TAU * n * i) / TABLE) / n) * Math.exp(-n / rolloff);
    tbl[i] = v;
  }
  return tbl;
};
const DARK = makeTable(2.2);
const MID = makeTable(4.5);

/** Slow, wide, detuned pad. */
function pad(t, midi, dur, vel, pan = 0) {
  const f = midiHz(midi);
  const start = S(t);
  const attack = 1.8;
  const release = 2.6;
  const len = S(dur + release);
  const voices = [-6, 6].map((cents, k) => ({ inc: (f * Math.pow(2, cents / 1200) * TABLE) / SR, ph: rand() * TABLE, pan: k ? 0.55 : -0.55 }));
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    let env = Math.min(1, tt / attack);
    env = env * env * (3 - 2 * env);
    if (tt > dur) env *= Math.max(0, 1 - (tt - dur) / release);
    const gt = (start + i) / SR;
    const bright = 0.5 + 0.5 * Math.sin(TAU * 0.05 * gt); // 8 cycles per loop
    for (const v of voices) {
      v.ph += v.inc;
      if (v.ph >= TABLE) v.ph -= TABLE;
      const j = v.ph | 0;
      const fr = v.ph - j;
      const d = DARK[j] + (DARK[j + 1] - DARK[j]) * fr;
      const m = MID[j] + (MID[j + 1] - MID[j]) * fr;
      put(B.pad, start + i, (d * (1 - bright) + m * bright) * env * vel * 0.05, Math.max(-1, Math.min(1, pan + v.pan)), 0.6);
    }
  }
}

/** Round, deep sine bass with a touch of second harmonic. */
function bass(t, midi, dur, vel) {
  const f = midiHz(midi);
  const start = S(t + jitter(0.006));
  const len = S(dur + 0.25);
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    let env = Math.min(1, tt / 0.012) * (0.72 + 0.28 * Math.exp(-tt / 0.3));
    if (tt > dur) env *= Math.exp(-(tt - dur) / 0.06);
    const ph = TAU * f * tt;
    const v = Math.tanh(1.4 * (Math.sin(ph) + 0.22 * Math.sin(2 * ph))) / Math.tanh(1.4);
    put(B.bass, start + i, v * env * vel * 0.32, 0);
  }
}

/** High, glassy bell that floats in the reverb, the "space" in the texture. */
function shimmer(t, midi, vel) {
  const f = midiHz(midi);
  const start = S(t);
  const len = S(5);
  const pan = jitter(0.7);
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    const env = Math.min(1, tt / 0.05) * Math.exp(-tt / 1.6);
    const v = Math.sin(TAU * f * tt) + 0.3 * Math.sin(TAU * f * 2.001 * tt) * Math.exp(-tt / 0.6);
    put(B.texture, start + i, v * env * vel * 0.03, pan, 1.4);
  }
}

// ——— drums (soft, lofi)
function kick(t, vel) {
  const start = S(t + jitter(0.004));
  let ph = 0;
  for (let i = 0; i < S(0.5); i++) {
    const tt = i / SR;
    const f = 46 + 70 * Math.exp(-tt / 0.035);
    ph += (TAU * f) / SR;
    const env = Math.min(1, tt / 0.002) * Math.exp(-tt / 0.17);
    put(B.drums, start + i, Math.sin(ph) * env * vel * 0.5, 0, 0.03);
  }
}

function brush(t, vel) {
  const start = S(t + jitter(0.01));
  const bp1 = new Biquad('bandpass', 2000, 0.8);
  const bp2 = new Biquad('bandpass', 3200, 0.6);
  for (let i = 0; i < S(0.45); i++) {
    const tt = i / SR;
    const n = noise();
    const hit = bp1.run(n) * Math.min(1, tt / 0.004) * Math.exp(-tt / 0.085);
    const sweep = bp2.run(n) * Math.exp(-tt / 0.22) * 0.35;
    const body = Math.sin(TAU * 190 * tt) * Math.exp(-tt / 0.05) * 0.35;
    put(B.drums, start + i, (hit + sweep + body) * vel * 0.34, 0.12, 0.12);
  }
}

function hat(t, vel) {
  const start = S(t + jitter(0.006));
  const bp = new Biquad('bandpass', 6200, 1.1);
  for (let i = 0; i < S(0.08); i++) {
    const tt = i / SR;
    put(B.drums, start + i, bp.run(noise()) * Math.exp(-tt / 0.022) * vel * 0.16, -0.32, 0.05);
  }
}

function shaker(t, vel) {
  const start = S(t + jitter(0.008));
  const bp = new Biquad('bandpass', 4800, 1.2);
  for (let i = 0; i < S(0.12); i++) {
    const tt = i / SR;
    const env = Math.min(1, tt / 0.018) * Math.exp(-tt / 0.045);
    put(B.drums, start + i, bp.run(noise()) * env * vel * 0.15, 0.35, 0.1);
  }
}

function rim(t, vel) {
  const start = S(t + jitter(0.006));
  const bp = new Biquad('bandpass', 1700, 2);
  for (let i = 0; i < S(0.1); i++) {
    const tt = i / SR;
    const v = Math.sin(TAU * 820 * tt) * Math.exp(-tt / 0.018) * 0.5 + bp.run(noise()) * Math.exp(-tt / 0.01);
    put(B.drums, start + i, v * vel * 0.18, 0.2, 0.15);
  }
}

// ——— harmony: an 8-bar ii–V-flavoured loop in D major
// Each chord: bass root, Rhodes voicing, pad voicing.
const CHORDS = [
  { root: 43, keys: [59, 62, 66, 69], pad: [55, 62, 66, 71] }, // Gmaj9
  { root: 42, keys: [57, 61, 64, 68], pad: [54, 61, 64, 69] }, // F#m9
  { root: 40, keys: [55, 59, 62, 66], pad: [52, 59, 62, 67] }, // Em9
  { root: 45, keys: [55, 61, 66, 71], pad: [57, 61, 64, 67] }, // A13
  { root: 38, keys: [54, 57, 61, 64], pad: [50, 57, 61, 66] }, // Dmaj9
  { root: 47, keys: [57, 61, 62, 66], pad: [54, 59, 62, 69] }, // Bm9
  { root: 40, keys: [55, 59, 62, 66], pad: [52, 59, 62, 67] }, // Em9
  { root: 45, keys: [55, 62, 64, 69], pad: [57, 62, 64, 67], alt: [55, 61, 65, 70] }, // A7sus4 → A7(b9)
];
const chordAt = (bar) => CHORDS[bar % 8];

// ——— melodies: [beat, midi, durationBeats, velocity] per bar (8 bars each)
const MELODY_1 = [
  [[1.5, 78, 0.5, 0.55], [2, 81, 1, 0.62], [3.5, 83, 0.5, 0.5], [4, 81, 1.5, 0.58]],
  [[2, 76, 0.5, 0.5], [2.5, 78, 0.5, 0.52], [3, 73, 1.5, 0.6]],
  [[1.5, 71, 0.5, 0.48], [2, 74, 0.5, 0.52], [2.5, 76, 0.5, 0.55], [3, 78, 1, 0.6], [4, 76, 0.5, 0.5], [4.5, 74, 0.5, 0.48]],
  [[1, 73, 1.5, 0.58], [3, 71, 0.5, 0.48], [3.5, 69, 1.5, 0.55]],
  [[1.5, 78, 0.5, 0.55], [2, 81, 0.5, 0.6], [2.5, 85, 1, 0.64], [3.5, 83, 0.5, 0.52], [4, 81, 1, 0.56]],
  [[1, 78, 2, 0.6], [3.5, 76, 0.5, 0.48], [4, 74, 1, 0.52]],
  [[1.5, 76, 0.5, 0.5], [2, 78, 0.5, 0.52], [2.5, 79, 0.5, 0.55], [3, 83, 1, 0.6], [4, 81, 0.5, 0.5], [4.5, 79, 0.5, 0.48]],
  [[1, 76, 2.5, 0.58], [4, 73, 1, 0.5]],
];
const MELODY_2 = [
  [[2, 74, 0.5, 0.5], [2.5, 76, 0.5, 0.52], [3, 78, 2, 0.58]],
  [[1.5, 76, 0.5, 0.5], [2, 73, 1, 0.55], [3.5, 69, 1.5, 0.52]],
  [[2, 71, 0.5, 0.48], [2.5, 74, 0.5, 0.5], [3, 79, 1, 0.58], [4, 78, 1, 0.54]],
  [[1, 76, 1, 0.55], [2, 73, 0.5, 0.5], [2.5, 71, 0.5, 0.48], [3, 69, 2, 0.55]],
  [[1.5, 69, 0.5, 0.48], [2, 74, 0.5, 0.52], [2.5, 78, 0.5, 0.55], [3, 81, 1.5, 0.6], [4.5, 79, 0.5, 0.5]],
  [[1, 78, 1, 0.56], [2, 74, 1, 0.52], [3, 71, 2, 0.55]],
  [[1.5, 67, 0.5, 0.46], [2, 71, 0.5, 0.5], [2.5, 74, 0.5, 0.52], [3, 78, 0.5, 0.55], [3.5, 76, 1.5, 0.56]],
  [[1, 74, 3, 0.56], [4.5, 73, 0.5, 0.46]],
];

function playMelody(melody, firstBar, { octave = 0, velScale = 1, sparse = false } = {}) {
  melody.forEach((notes, k) => {
    notes.forEach(([beat, midi, len, vel], j) => {
      if (sparse && j % 2 === 1) return;
      piano(at(firstBar + k, beat, 0.05), midi + octave, len * BEAT, vel * velScale);
    });
  });
}

// ——— arrangement
// A  bars 0–7   : intro — pads, long Rhodes chords, bells, shaker enters
// B  bars 8–23  : groove — drums, bass, Rhodes comping, piano theme
// C  bars 24–31 : breakdown — arpeggios, minimal percussion, floating piano
// D  bars 32–47 : groove again with the answering theme, fill back to the top

for (let bar = 0; bar < BARS; bar++) {
  const c = chordAt(bar);
  const section = bar < 8 ? 'A' : bar < 24 ? 'B' : bar < 32 ? 'C' : 'D';
  const barT = at(bar, 1);
  const last = bar === BARS - 1;

  // Pad bed throughout, softer under the groove.
  const padVel = section === 'A' ? 0.8 + bar * 0.02 : section === 'C' ? 0.9 : 0.6;
  c.pad.forEach((m, k) => pad(barT, m, 4 * BEAT + 0.4, padVel, (k - 1.5) * 0.25));

  // Rhodes
  const voicing = (beat) => (c.alt && beat >= 3 ? c.alt : c.keys);
  const strum = (beat, len, vel) =>
    voicing(beat).forEach((m, k) => rhodes(at(bar, beat) + k * 0.011, m, len * BEAT, vel * (0.9 + rand() * 0.15), -0.15 + k * 0.1));
  if (section === 'A') {
    strum(1, 3.6, 0.42);
  } else if (section === 'C') {
    // Gentle broken-chord arpeggio
    const notes = [...c.keys, c.keys[2] + 12, c.keys[1] + 12, c.keys[3], c.keys[1]];
    notes.forEach((m, k) => rhodes(at(bar, 1 + k * 0.5), m, 0.9 * BEAT, 0.3 + (k === 0 ? 0.1 : 0), -0.4 + k * 0.11));
  } else {
    strum(1, 1.4, 0.5);
    strum(2.5, 0.9, 0.34);
    if (bar % 2 === 1) strum(4.5, 0.4, 0.26);
    else strum(4, 0.8, 0.28);
  }

  // Bass
  if (section === 'A' && bar >= 4) bass(barT, c.root, 3.6 * BEAT, 0.45);
  if (section === 'C') {
    bass(barT, c.root, 2.6 * BEAT, 0.5);
    bass(at(bar, 3.5), c.root + 7, 0.9 * BEAT, 0.38);
  }
  if (section === 'B' || section === 'D') {
    const next = chordAt(bar + 1).root;
    bass(barT, c.root, 1.35 * BEAT, 0.62);
    bass(at(bar, 2.5), c.root + 12, 0.4 * BEAT, 0.38);
    bass(at(bar, 3), c.root + 7, 0.9 * BEAT, 0.5);
    bass(at(bar, 4.5), next + (next > c.root ? -1 : 1), 0.45 * BEAT, 0.42); // chromatic approach
  }

  // Drums
  if (section === 'A' && bar >= 4) {
    for (let e = 0; e < 8; e++) shaker(at(bar, 1 + e * 0.5), e % 2 ? 0.45 : 0.3);
    if (bar === 7) {
      brush(at(bar, 4), 0.35);
      brush(at(bar, 4.5), 0.45);
    }
  }
  if (section === 'B' || section === 'D') {
    const endFill = last;
    kick(at(bar, 1), 0.85);
    kick(at(bar, 2.5), 0.55);
    if (bar % 4 === 3) kick(at(bar, 3.75, 0), 0.45);
    else kick(at(bar, 3), 0.7);
    brush(at(bar, 2), 0.62);
    if (!endFill) brush(at(bar, 4), 0.66);
    for (let e = 0; e < 8; e++) {
      if (endFill && e >= 6) break;
      hat(at(bar, 1 + e * 0.5), e % 2 ? 0.42 : 0.6);
    }
    if (bar % 8 === 7 && !endFill) {
      brush(at(bar, 4.5), 0.4);
      rim(at(bar, 4.75, 0), 0.4);
    }
    if (endFill) {
      // Soft fill that breathes out into the intro.
      brush(at(bar, 3.5), 0.4);
      brush(at(bar, 3.75, 0), 0.32);
      brush(at(bar, 4), 0.26);
    }
  }
  if (section === 'C') {
    kick(barT, 0.6);
    rim(at(bar, 3), 0.42);
    for (let e = 0; e < 8; e++) shaker(at(bar, 1 + e * 0.5), e % 2 ? 0.5 : 0.32);
  }

  // Bells drifting through the quiet sections
  if ((section === 'A' || section === 'C') && bar % 2 === 0) {
    const tones = [c.keys[2] + 24, c.keys[3] + 24, c.keys[1] + 24];
    shimmer(at(bar, 2.5), tones[bar % 3], 0.8);
  }
}

// Piano themes
playMelody(MELODY_1, 8);
playMelody(MELODY_2, 16, { velScale: 0.95 });
playMelody(MELODY_1, 24, { octave: 12, velScale: 0.6, sparse: true });
playMelody(MELODY_2, 32, { velScale: 0.95 });
playMelody(MELODY_1, 40, { velScale: 0.9 });

// Reverse-swell pad leading from the last bar back into the first.
pad(at(BARS - 1, 3), 74, 2 * BEAT + 1.2, 0.5, 0);
pad(at(BARS - 1, 3), 66, 2 * BEAT + 1.2, 0.5, 0);

// ——— atmosphere: vinyl crackle, hiss and a slow cosmic wind
{
  const hissBp = [new Biquad('bandpass', 1800, 0.4), new Biquad('bandpass', 1900, 0.4)];
  for (let i = 0; i < N; i++) {
    B.crackle.L[i] += hissBp[0].run(noise()) * 0.0045;
    B.crackle.R[i] += hissBp[1].run(noise()) * 0.0045;
  }
  const pops = Math.round(LOOP * 2.2);
  for (let k = 0; k < pops; k++) {
    const start = Math.floor(rand() * N);
    const amp = (0.02 + Math.pow(rand(), 3) * 0.1) * (rand() < 0.5 ? 1 : -1);
    const bp = new Biquad('bandpass', 1200 + rand() * 2200, 1.5);
    const pan = jitter(0.6);
    for (let i = 0; i < S(0.006); i++) put(B.crackle, start + i, bp.run(i === 0 ? amp * 8 : noise() * amp) * Math.exp(-i / 60), pan);
  }
  // Wind: noise through a slowly wandering band-pass, a different phase per ear.
  for (const [ch, offset] of [['L', 0], ['R', 1.7]]) {
    const out = B.texture[ch];
    let bp = new Biquad('bandpass', 500, 0.9);
    for (let i = 0; i < N; i++) {
      if (i % 512 === 0) {
        const sweep = 0.5 + 0.5 * Math.sin((TAU * 4 * i) / N + offset); // 4 cycles per loop
        const nb = new Biquad('bandpass', 260 + sweep * 620, 0.9);
        nb.x1 = bp.x1; nb.x2 = bp.x2; nb.y1 = bp.y1; nb.y2 = bp.y2;
        bp = nb;
      }
      const swell = 0.6 + 0.4 * Math.sin((TAU * 2 * i) / N + offset);
      out[i] += bp.run(noise()) * 0.016 * swell;
    }
  }
}

// ——— reverb (Freeverb-style), rendered periodically so tails wrap around
function reverb(input, spread) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((l) => ({ buf: new Float32Array(l + spread), i: 0, store: 0 }));
  const aps = [556, 441, 341, 225].map((l) => ({ buf: new Float32Array(l + spread), i: 0 }));
  const feedback = 0.86;
  const damp = 0.42;
  const pre = new Biquad('highpass', 180);
  return periodic(input, () => (x) => {
    const xin = pre.run(x) * 0.015;
    let y = 0;
    for (const c of combs) {
      const o = c.buf[c.i];
      c.store = o * (1 - damp) + c.store * damp;
      c.buf[c.i] = xin + c.store * feedback;
      c.i = (c.i + 1) % c.buf.length;
      y += o;
    }
    for (const a of aps) {
      const o = a.buf[a.i];
      a.buf[a.i] = y + o * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      y = o - y;
    }
    return y;
  });
}

console.log('Rendering reverb…');
const verbL = reverb(B.verbSend.L, 0);
const verbR = reverb(B.verbSend.R, 23);

// ——— mix the musical buses, then apply lofi tape wow & flutter
const music = { L: new Float32Array(N), R: new Float32Array(N) };
for (const ch of ['L', 'R']) {
  const drumsLp = periodic(B.drums[ch], () => {
    const lp = new Biquad('lowpass', 6500, 0.6);
    return (x) => lp.run(x);
  });
  const verb = ch === 'L' ? verbL : verbR;
  for (let i = 0; i < N; i++) {
    music[ch][i] =
      B.keys[ch][i] * 1.0 +
      B.piano[ch][i] * 1.0 +
      B.pad[ch][i] * 1.0 +
      B.bass[ch][i] * 0.9 +
      drumsLp[i] * 0.85 +
      B.texture[ch][i] * 1.0 +
      verb[i] * 0.9;
  }
}

console.log('Applying tape wow…');
const wowed = { L: new Float32Array(N), R: new Float32Array(N) };
for (let i = 0; i < N; i++) {
  // 80 wow cycles and 1120 flutter cycles per loop: both periodic.
  const d = 0.004 * SR + 0.0011 * SR * Math.sin((TAU * 80 * i) / N) + 0.00012 * SR * Math.sin((TAU * 1120 * i) / N);
  const pos = i - d;
  const j = Math.floor(pos);
  const fr = pos - j;
  const a = ((j % N) + N) % N;
  const b = (a + 1) % N;
  wowed.L[i] = music.L[a] * (1 - fr) + music.L[b] * fr;
  wowed.R[i] = music.R[a] * (1 - fr) + music.R[b] * fr;
}

// ——— master: gentle high-pass, soft top roll-off, soft saturation, normalise
console.log('Mastering…');
const master = {};
for (const ch of ['L', 'R']) {
  const summed = new Float32Array(N);
  for (let i = 0; i < N; i++) summed[i] = wowed[ch][i] + B.crackle[ch][i];
  master[ch] = periodic(summed, () => {
    const hp = new Biquad('highpass', 32, 0.7);
    const lp = new Biquad('lowpass', 9000, 0.6);
    return (x) => lp.run(hp.run(x));
  });
}
let peak = 0;
for (const ch of ['L', 'R']) for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(master[ch][i]));
const drive = 1.25;
const pre = 0.95 / peak;
let peak2 = 0;
for (const ch of ['L', 'R']) {
  for (let i = 0; i < N; i++) {
    const v = Math.tanh(master[ch][i] * pre * drive) / Math.tanh(drive);
    master[ch][i] = v;
    peak2 = Math.max(peak2, Math.abs(v));
  }
}
const gain = 0.84 / peak2;
let sumSq = 0;
for (const ch of ['L', 'R']) for (let i = 0; i < N; i++) {
  master[ch][i] *= gain;
  sumSq += master[ch][i] * master[ch][i];
}
console.log(`Peak normalised to -1.5 dBFS; RMS ${(20 * Math.log10(Math.sqrt(sumSq / (2 * N)))).toFixed(1)} dBFS`);

// ——— write WAV, encode MP3
// One second of wrapped audio on each side. The player loops between
// PAD and PAD + LOOP, so any encoder delay shifts both loop points equally
// and the seam stays inside continuous, periodic audio.
const PAD = SR;
const TOTAL = N + 2 * PAD;
const tmpWav = resolve(root, 'scripts/.soundtrack.wav');
const data = Buffer.alloc(44 + TOTAL * 4);
data.write('RIFF', 0);
data.writeUInt32LE(36 + TOTAL * 4, 4);
data.write('WAVE', 8);
data.write('fmt ', 12);
data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20);
data.writeUInt16LE(2, 22);
data.writeUInt32LE(SR, 24);
data.writeUInt32LE(SR * 4, 28);
data.writeUInt16LE(4, 32);
data.writeUInt16LE(16, 34);
data.write('data', 36);
data.writeUInt32LE(TOTAL * 4, 40);
for (let k = 0; k < TOTAL; k++) {
  const i = (((k - PAD) % N) + N) % N;
  // Triangular dither before quantising to 16-bit.
  const l = master.L[i] * 32767 + (rand() - rand());
  const r = master.R[i] * 32767 + (rand() - rand());
  data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(l))), 44 + k * 4);
  data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(r))), 46 + k * 4);
}
writeFileSync(tmpWav, data);
mkdirSync(dirname(OUT_MP3), { recursive: true });
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmpWav, '-codec:a', 'libmp3lame', '-b:a', '160k', '-ar', String(SR), OUT_MP3], { stdio: 'inherit' });
rmSync(tmpWav);
console.log(`Wrote ${OUT_MP3} (${LOOP.toFixed(3)} s loop, ${PAD / SR} s wrap padding each side)`);
