import { rgba, type RGB } from './math';

/**
 * Pre-rendered glow textures. Drawing a cached radial gradient with
 * drawImage is far cheaper than building gradients every frame.
 */
const glowCache = new Map<string, HTMLCanvasElement>();
const spikeCache = new Map<string, HTMLCanvasElement>();

function makeCanvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

export function glowSprite(rgb: RGB): HTMLCanvasElement {
  const key = rgb.join(',');
  let c = glowCache.get(key);
  if (c) return c;
  const size = 128;
  c = makeCanvas(size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // A soft atmospheric halo: bright near the centre, falling off like scattered light.
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.04, rgba(rgb, 0.7));
  g.addColorStop(0.12, rgba(rgb, 0.3));
  g.addColorStop(0.26, rgba(rgb, 0.11));
  g.addColorStop(0.5, rgba(rgb, 0.03));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowCache.set(key, c);
  return c;
}

/**
 * The bright heart of a star: a pinpoint of white bleeding into its tint
 * over a very short distance, the way a real star saturates a sensor.
 */
const coreCache = new Map<string, HTMLCanvasElement>();
export function coreSprite(rgb: RGB): HTMLCanvasElement {
  const key = rgb.join(',');
  let c = coreCache.get(key);
  if (c) return c;
  const size = 64;
  c = makeCanvas(size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.08, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, rgba(rgb, 0.85));
  g.addColorStop(0.34, rgba(rgb, 0.32));
  g.addColorStop(0.6, rgba(rgb, 0.07));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  coreCache.set(key, c);
  return c;
}

/** Delicate four-point diffraction spikes, tapering to nothing. */
export function spikeSprite(rgb: RGB): HTMLCanvasElement {
  const key = rgb.join(',');
  let c = spikeCache.get(key);
  if (c) return c;
  const size = 512;
  const mid = size / 2;
  c = makeCanvas(size);
  const ctx = c.getContext('2d')!;
  const drawArm = (horizontal: boolean) => {
    const g = horizontal ? ctx.createLinearGradient(0, 0, size, 0) : ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, rgba(rgb, 0));
    g.addColorStop(0.3, rgba(rgb, 0.05));
    g.addColorStop(0.44, rgba(rgb, 0.3));
    g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.56, rgba(rgb, 0.3));
    g.addColorStop(0.7, rgba(rgb, 0.05));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = g;
    // Taper: wider near the centre, hairline at the tips.
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(0, mid);
      ctx.lineTo(mid, mid - 1.1);
      ctx.lineTo(size, mid);
      ctx.lineTo(mid, mid + 1.1);
    } else {
      ctx.moveTo(mid, 0);
      ctx.lineTo(mid + 1.1, mid);
      ctx.lineTo(mid, size);
      ctx.lineTo(mid - 1.1, mid);
    }
    ctx.closePath();
    ctx.fill();
  };
  drawArm(true);
  drawArm(false);
  spikeCache.set(key, c);
  return c;
}

/** Soft cloud texture for nebulae, made of overlapping blurred blobs. */
export function nebulaSprite(colors: RGB[], seed: number): HTMLCanvasElement {
  const size = 256;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d')!;
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const col = colors[i % colors.length];
    const r = size * (0.12 + rnd() * 0.3);
    const angle = rnd() * Math.PI * 2;
    const dist = rnd() * size * 0.26;
    const x = size / 2 + Math.cos(angle) * dist;
    const y = size / 2 + Math.sin(angle) * dist * 0.7;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col, 0.16 + rnd() * 0.1));
    g.addColorStop(0.5, rgba(col, 0.06));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  // Fade the edges so the cloud never shows a square boundary.
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size / 2);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Very wide, gentle atmospheric scatter around bright stars. */
const haloCache = new Map<string, HTMLCanvasElement>();
export function haloSprite(rgb: RGB): HTMLCanvasElement {
  const key = rgb.join(',');
  let c = haloCache.get(key);
  if (c) return c;
  const size = 128;
  c = makeCanvas(size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, rgba(rgb, 0.5));
  g.addColorStop(0.18, rgba(rgb, 0.22));
  g.addColorStop(0.45, rgba(rgb, 0.07));
  g.addColorStop(0.75, rgba(rgb, 0.015));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  haloCache.set(key, c);
  return c;
}

/**
 * A soft pool of darkness drawn beneath a moment star. Additive light alone
 * disappears over the bright galactic core; this restores local contrast.
 */
let shadow: HTMLCanvasElement | null = null;
export function contrastSprite(): HTMLCanvasElement {
  if (shadow) return shadow;
  const size = 96;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(2,3,10,0.85)');
  g.addColorStop(0.35, 'rgba(2,3,10,0.45)');
  g.addColorStop(0.7, 'rgba(2,3,10,0.12)');
  g.addColorStop(1, 'rgba(2,3,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  shadow = c;
  return c;
}
