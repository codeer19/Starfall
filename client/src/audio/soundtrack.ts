/**
 * STARFALL's background soundtrack.
 *
 * A single Web Audio graph lives outside React, so route changes, re-renders
 * and star interactions can never restart or duplicate it. Web Audio loops
 * with sample accuracy, unlike <audio loop>, which leaves a gap at the seam.
 *
 * The file contains one second of wrapped audio on each side of a perfectly
 * periodic 160 s loop (see scripts/compose-soundtrack.mjs), so the loop
 * points always fall inside continuous music.
 */

const SRC = `${import.meta.env.BASE_URL}audio/midnight-lofi.mp3`;
const LOOP_START = 1;
const LOOP_LENGTH = 160;
const VOLUME = 0.18;
const FADE_IN = 4;
const RESUME_FADE = 2;
const HIDE_FADE = 0.8;

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const;

type AudioContextCtor = typeof AudioContext;

let installed = false;
let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let source: AudioBufferSourceNode | null = null;
let fileRequest: Promise<ArrayBuffer> | null = null;
let starting = false;
let failed = false;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

function fetchFile() {
  fileRequest ??= fetch(SRC).then((res) => {
    if (!res.ok) throw new Error(`Soundtrack request failed (${res.status})`);
    return res.arrayBuffer();
  });
  return fileRequest;
}

function rampTo(value: number, seconds: number) {
  if (!ctx || !gain) return;
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  // Exponential-feeling fade without hitting zero (which exponential ramps can't).
  gain.gain.setTargetAtTime(value, now, seconds / 4);
}

function removeGestureListeners() {
  for (const type of GESTURES) window.removeEventListener(type, onGesture, true);
}

async function start() {
  if (source || starting || failed) return;
  starting = true;
  try {
    if (!ctx) {
      const Ctor: AudioContextCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio is not supported');
      ctx = new Ctor({ latencyHint: 'playback' });
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    }
    // resume() must be called inside the gesture handler, before any await.
    const resuming = ctx.resume();
    const [data] = await Promise.all([fetchFile(), resuming]);
    if (ctx.state !== 'running') return; // the browser didn't accept this gesture; wait for the next one
    const buffer = await ctx.decodeAudioData(data.slice(0));
    if (source) return;
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = true;
    node.loopStart = LOOP_START;
    node.loopEnd = Math.min(buffer.duration, LOOP_START + LOOP_LENGTH);
    node.connect(gain!);
    node.start(0, LOOP_START);
    source = node;
    removeGestureListeners();
    if (document.visibilityState === 'visible') rampTo(VOLUME, FADE_IN);
    else void ctx.suspend();
  } catch (err) {
    // Missing file, decode failure or no Web Audio: STARFALL simply stays silent.
    failed = true;
    removeGestureListeners();
    console.warn('[starfall] soundtrack unavailable:', (err as Error).message);
  } finally {
    starting = false;
  }
}

function onGesture() {
  void start();
}

function onVisibility() {
  if (!ctx || !source) return;
  clearTimeout(hideTimer);
  if (document.visibilityState === 'hidden') {
    // Fade out gently, then suspend so a background tab uses no audio CPU.
    rampTo(0, HIDE_FADE);
    hideTimer = setTimeout(() => {
      if (document.visibilityState === 'hidden') void ctx?.suspend();
    }, HIDE_FADE * 1000 + 100);
  } else {
    void ctx.resume().then(() => rampTo(VOLUME, RESUME_FADE));
  }
}

/** Call once at startup. Safe to call again; later calls do nothing. */
export function installSoundtrack() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  for (const type of GESTURES) window.addEventListener(type, onGesture, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  // Warm the cache once the sky has had a moment to load, so the music can start promptly.
  const prefetch = () => void fetchFile().catch(() => undefined);
  if ('requestIdleCallback' in window) window.requestIdleCallback(prefetch, { timeout: 4000 });
  else setTimeout(prefetch, 2500);
}
