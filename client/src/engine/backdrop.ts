import { hexToRgb, rgba, type RGB } from './math';
import { glowSprite, nebulaSprite, spikeSprite } from './sprites';

interface BgStar {
  x: number;
  y: number;
  size: number;
  alpha: number;
  twinkle: number;
  phase: number;
  tint: number;
  spike: boolean;
}

interface Layer {
  parallax: number;
  stars: BgStar[];
}

interface Nebula {
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  scale: number;
  alpha: number;
  drift: number;
  phase: number;
}

interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  tint: number;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  age: number;
  width: number;
}

export interface Camera {
  x: number;
  y: number;
  z: number;
}

const TILE = 1600;
/** Warm white, cool white, pale blue, gold. Real stars, not neon. */
const TINTS: RGB[] = [hexToRgb('#FFF6EA'), hexToRgb('#E8EEFF'), hexToRgb('#C4D8FF'), hexToRgb('#FFE1AE')];
const TINT_STYLES = TINTS.map((t) => rgba(t, 1));
const DUST_TINTS = ['#C9B8FF', '#FFB8DA', '#B9D6FF'];

/** The Milky Way crosses the sky on a gentle diagonal, lower-left to upper-right. */
const PHOTO_ANGLE = -0.3;
/** How far the photograph shifts as the camera pans (world units → pixels). */
const PHOTO_PARALLAX = 0.022;
/** Native-resolution crops of ESO's panorama: a fast 3K first, then the full 6K master. */
const PHOTO_SMALL = `${import.meta.env.BASE_URL}sky/milky-way-3k.jpg`;
const PHOTO_LARGE = `${import.meta.env.BASE_URL}sky/milky-way-6k.jpg`;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * Everything behind the moments: a real Milky Way photograph, a soft
 * nebula glow, a sparse parallax star field, drifting dust and the
 * occasional meteor.
 */
export class Backdrop {
  private layers: Layer[] = [];
  private nebulae: Nebula[] = [];
  private dust: Dust[] = [];
  private meteors: Meteor[] = [];
  private nextMeteor = 4;
  private vignette: HTMLCanvasElement | null = null;
  private grade: HTMLCanvasElement | null = null;
  private photo: HTMLImageElement | null = null;
  private photoAlpha = 0;
  private anchor = { x: 0, y: 0 };
  private w = 0;
  private h = 0;
  /** Multiplier for meteor frequency; replay mode asks for more. */
  meteorRate = 1;

  constructor(private reducedMotion: boolean) {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    // The photograph carries the dense star field. These sparse layers add depth through parallax.
    const specs = [
      // Deliberately small and dim: these must never compete with the moment stars.
      { parallax: 0.1, count: 120, size: [0.45, 0.95], alpha: [0.18, 0.45], twinkleShare: 0.12, spikeShare: 0 },
      { parallax: 0.24, count: 30, size: [0.8, 1.45], alpha: [0.28, 0.55], twinkleShare: 0.3, spikeShare: 0.04 },
    ];
    for (const s of specs) {
      const stars: BgStar[] = [];
      for (let i = 0; i < s.count; i++) {
        const tintRoll = rnd();
        stars.push({
          x: rnd() * TILE,
          y: rnd() * TILE,
          size: s.size[0] + Math.pow(rnd(), 2.6) * (s.size[1] - s.size[0]),
          alpha: s.alpha[0] + rnd() * (s.alpha[1] - s.alpha[0]),
          twinkle: rnd() < s.twinkleShare ? 0.4 + rnd() * 1.4 : 0,
          phase: rnd() * Math.PI * 2,
          tint: tintRoll < 0.45 ? 0 : tintRoll < 0.75 ? 1 : tintRoll < 0.9 ? 2 : 3,
          spike: rnd() < s.spikeShare,
        });
      }
      this.layers.push({ parallax: s.parallax, stars });
    }

    // Faint indigo/violet clouds that breathe very slowly over the photograph.
    const palettes: RGB[][] = [
      [hexToRgb('#4B3BC4'), hexToRgb('#201747'), hexToRgb('#2E2A8F')],
      [hexToRgb('#2C4C9C'), hexToRgb('#6B8FD6'), hexToRgb('#1A1C4F')],
      [hexToRgb('#B05C9E'), hexToRgb('#5A3FBF'), hexToRgb('#201747')],
      [hexToRgb('#1E3A6E'), hexToRgb('#4B3BC4')],
    ];
    const placements = [
      { x: 0.2, y: 0.72, scale: 5.4, alpha: 0.3 },
      { x: 0.74, y: 0.28, scale: 4.6, alpha: 0.24 },
      { x: 0.5, y: 0.5, scale: 6.2, alpha: 0.16 },
      { x: 0.92, y: 0.9, scale: 3.8, alpha: 0.22 },
    ];
    placements.forEach((p, i) =>
      this.nebulae.push({
        sprite: nebulaSprite(palettes[i], 1000 + i * 977),
        x: p.x,
        y: p.y,
        scale: p.scale,
        alpha: p.alpha,
        drift: 0.008 + i * 0.003,
        phase: i * 1.7,
      }),
    );

    for (let i = 0; i < 34; i++) {
      this.dust.push({
        x: rnd(),
        y: rnd(),
        vx: (rnd() - 0.5) * 0.0025,
        vy: -0.0012 - rnd() * 0.0025,
        size: 0.5 + rnd() * 1.1,
        alpha: 0.05 + rnd() * 0.14,
        phase: rnd() * Math.PI * 2,
        tint: Math.floor(rnd() * DUST_TINTS.length),
      });
    }

    const load = (src: string, onReady: (img: HTMLImageElement) => void) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        // Decode off the main thread before the first draw so the swap never hitches.
        img.decode().catch(() => undefined).then(() => onReady(img));
      };
      img.src = src;
    };
    load(PHOTO_SMALL, (img) => {
      if (!this.photo || this.photo.width < img.width) this.photo = img;
      // Screens that would magnify the 3K crop get the native 6K master.
      const devicePx = Math.max(window.innerWidth, window.innerHeight) * Math.min(window.devicePixelRatio || 1, 2);
      if (devicePx > 1100) load(PHOTO_LARGE, (large) => (this.photo = large));
    });
  }

  /** Pins the photograph so the galactic core sits behind the given world point. */
  setAnchor(x: number, y: number) {
    this.anchor = { x, y };
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const half = (cw: number, ch: number) => {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(cw / 2));
      c.height = Math.max(1, Math.round(ch / 2));
      return c;
    };

    // Edge vignette keeps the UI corners readable and the centre luminous.
    const v = half(w, h);
    const vctx = v.getContext('2d')!;
    const vg = vctx.createRadialGradient(v.width / 2, v.height * 0.48, Math.min(v.width, v.height) * 0.28, v.width / 2, v.height / 2, Math.max(v.width, v.height) * 0.78);
    vg.addColorStop(0, 'rgba(4,5,15,0)');
    vg.addColorStop(0.72, 'rgba(4,5,15,0.2)');
    vg.addColorStop(1, 'rgba(3,4,12,0.6)');
    vctx.fillStyle = vg;
    vctx.fillRect(0, 0, v.width, v.height);
    // Slightly deeper at the top and bottom where the navigation and controls live.
    const lg = vctx.createLinearGradient(0, 0, 0, v.height);
    lg.addColorStop(0, 'rgba(4,5,15,0.42)');
    lg.addColorStop(0.16, 'rgba(4,5,15,0)');
    lg.addColorStop(0.82, 'rgba(4,5,15,0)');
    lg.addColorStop(1, 'rgba(4,5,15,0.4)');
    vctx.fillStyle = lg;
    vctx.fillRect(0, 0, v.width, v.height);
    this.vignette = v;

    // Colour grade: a cool indigo cast at the edges, leaving the core's warmth intact.
    const g = half(w, h);
    const gctx = g.getContext('2d')!;
    const gg = gctx.createRadialGradient(g.width * 0.5, g.height * 0.5, 0, g.width * 0.5, g.height * 0.5, Math.max(g.width, g.height) * 0.7);
    gg.addColorStop(0, 'rgba(120,90,200,0.0)');
    gg.addColorStop(0.55, 'rgba(70,60,170,0.35)');
    gg.addColorStop(1, 'rgba(32,23,90,0.6)');
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, g.width, g.height);
    this.grade = g;
  }

  /** Photograph, grade and nebulae. `dim` (0..1) quiets the sky while something is in focus. */
  drawBack(ctx: CanvasRenderingContext2D, cam: Camera, t: number, dt: number, dim: number) {
    const { w, h } = this;
    ctx.fillStyle = '#05060F';
    ctx.fillRect(0, 0, w, h);

    if (this.photo) {
      this.photoAlpha = Math.min(1, this.photoAlpha + dt / 1.6);
      this.drawPhoto(ctx, cam, t, dim);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0A0E24');
      sky.addColorStop(1, '#080B1D');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.grade) {
      // A light touch: enough indigo to sit with the UI, not enough to mute the dust lanes.
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.5;
      ctx.drawImage(this.grade, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    ctx.globalCompositeOperation = 'screen';
    const base = Math.max(w, h);
    for (const n of this.nebulae) {
      const drawSize = ((base * n.scale) / 4.2) * (1 + (cam.z - 1) * 0.06);
      const span = base * 1.6;
      const nx = mod(n.x * span - cam.x * 0.035 + Math.sin(t * n.drift + n.phase) * 50, span) - (span - w) / 2;
      const ny = mod(n.y * span - cam.y * 0.035 + Math.cos(t * n.drift * 0.8 + n.phase) * 36, span) - (span - h) / 2;
      const breathe = this.reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(t * 0.09 + n.phase);
      // Kept faint so the photograph's own structure stays crisp underneath.
      ctx.globalAlpha = n.alpha * 0.55 * breathe * (1 - dim * 0.5);
      for (let ix = -1; ix <= 1; ix++) {
        const x = nx + ix * span;
        if (x + drawSize / 2 < 0 || x - drawSize / 2 > w) continue;
        for (let iy = -1; iy <= 1; iy++) {
          const y = ny + iy * span;
          if (y + drawSize / 2 < 0 || y - drawSize / 2 > h) continue;
          ctx.drawImage(n.sprite, x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
        }
      }
    }

    // A very slow wash of light, like thin high cloud catching starlight.
    if (!this.reducedMotion) {
      const lx = w * (0.5 + 0.35 * Math.sin(t * 0.021));
      const ly = h * (0.45 + 0.25 * Math.cos(t * 0.017));
      const light = ctx.createRadialGradient(lx, ly, 0, lx, ly, base * 0.6);
      light.addColorStop(0, 'rgba(185,200,255,0.045)');
      light.addColorStop(1, 'rgba(185,200,255,0)');
      ctx.globalAlpha = 1 - dim * 0.6;
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawPhoto(ctx: CanvasRenderingContext2D, cam: Camera, t: number, dim: number) {
    const img = this.photo!;
    const { w, h } = this;
    const cos = Math.cos(PHOTO_ANGLE);
    const sin = Math.sin(PHOTO_ANGLE);
    const coverW = w * Math.abs(cos) + h * Math.abs(sin);
    const coverH = w * Math.abs(sin) + h * Math.abs(cos);
    // Scale only as much as needed to cover the rotated viewport. Any extra
    // magnification is what made the photograph soft.
    const zoom = 1 + Math.max(0, cam.z - 1) * 0.03;
    const dispH = coverH * 1.03 * zoom;
    const dispW = (img.width / img.height) * dispH;

    // Camera offset expressed in the photograph's rotated frame.
    const dx = (cam.x - this.anchor.x) * PHOTO_PARALLAX;
    const dy = (cam.y - this.anchor.y) * PHOTO_PARALLAX;
    const u = dx * cos + dy * sin;
    const maxV = (dispH - coverH) / 2 - 2;
    const v = Math.max(-maxV, Math.min(maxV, -dx * sin + dy * cos));
    // The sky turns, imperceptibly.
    const drift = this.reducedMotion ? 0 : t * 0.6;

    const base = -dispW / 2 - u - drift;
    const start = mod(base + coverW / 2, dispW) - coverW / 2 - dispW;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(PHOTO_ANGLE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = this.photoAlpha * (1 - dim * 0.25);
    for (let x = start; x < coverW / 2; x += dispW) {
      ctx.drawImage(img, Math.round(x), Math.round(-dispH / 2 - v), Math.ceil(dispW) + 1, Math.round(dispH));
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // The faintest veil for legibility; the photograph's own dark sky does the rest.
    ctx.fillStyle = 'rgba(5,6,18,0.07)';
    ctx.fillRect(0, 0, w, h);
  }

  drawStars(ctx: CanvasRenderingContext2D, cam: Camera, t: number, dt: number, dim: number) {
    const { w, h } = this;
    const fade = 1 - dim * 0.5;
    for (const layer of this.layers) {
      const zf = 1 + (cam.z - 1) * layer.parallax * 0.6;
      const tile = TILE * zf;
      const ox = mod(-cam.x * layer.parallax * zf, tile);
      const oy = mod(-cam.y * layer.parallax * zf, tile);
      const tilesX = Math.ceil(w / tile) + 1;
      const tilesY = Math.ceil(h / tile) + 1;
      let lastTint = -1;
      for (const s of layer.stars) {
        const tw = s.twinkle && !this.reducedMotion ? 0.7 + 0.3 * Math.sin(t * s.twinkle + s.phase) : 1;
        const a = s.alpha * tw * fade;
        if (a < 0.03) continue;
        const sz = s.size * Math.sqrt(zf);
        for (let ix = -1; ix < tilesX; ix++) {
          const x = s.x * zf + ox + ix * tile;
          if (x < -12 || x > w + 12) continue;
          for (let iy = -1; iy < tilesY; iy++) {
            const y = s.y * zf + oy + iy * tile;
            if (y < -12 || y > h + 12) continue;
            if (s.tint !== lastTint) {
              ctx.fillStyle = TINT_STYLES[s.tint];
              lastTint = s.tint;
            }
            ctx.globalAlpha = a;
            if (sz < 1.2) {
              ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
              continue;
            }
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = a * 0.22;
            ctx.drawImage(glowSprite(TINTS[s.tint]), x - sz * 3, y - sz * 3, sz * 6, sz * 6);
            if (s.spike) {
              const S = sz * 12;
              ctx.globalAlpha = a * 0.2;
              ctx.drawImage(spikeSprite(TINTS[s.tint]), x - S / 2, y - S / 2, S, S);
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.arc(x, y, Math.max(0.6, sz * 0.32), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = 1;

    // Cosmic dust drifting in screen space with a gentle parallax.
    if (!this.reducedMotion) {
      for (const d of this.dust) {
        d.x = mod(d.x + d.vx * dt, 1);
        d.y = mod(d.y + d.vy * dt, 1);
        const x = mod(d.x * w - cam.x * 0.4, w);
        const y = mod(d.y * h - cam.y * 0.4, h);
        ctx.globalAlpha = d.alpha * (0.6 + 0.4 * Math.sin(t * 0.5 + d.phase)) * fade;
        ctx.fillStyle = DUST_TINTS[d.tint];
        ctx.beginPath();
        ctx.arc(x, y, d.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    this.updateMeteors(ctx, dt, dim);
  }

  private updateMeteors(ctx: CanvasRenderingContext2D, dt: number, dim: number) {
    const { w, h } = this;
    this.nextMeteor -= dt * this.meteorRate * (this.reducedMotion ? 0.25 : 1);
    if (this.nextMeteor <= 0) {
      this.nextMeteor = 6 + Math.random() * 9;
      const fromLeft = Math.random() < 0.5;
      const angle = (fromLeft ? 0.38 : Math.PI - 0.38) + (Math.random() - 0.5) * 0.3;
      const speed = 1000 + Math.random() * 700;
      this.meteors.push({
        x: fromLeft ? Math.random() * w * 0.6 : w * 0.4 + Math.random() * w * 0.6,
        y: Math.random() * h * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 140 + Math.random() * 180,
        life: 0.6 + Math.random() * 0.5,
        age: 0,
        width: 0.7 + Math.random() * 0.6,
      });
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.age += dt;
      if (m.age > m.life) {
        this.meteors.splice(i, 1);
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const p = m.age / m.life;
      const alpha = Math.sin(p * Math.PI) * (1 - dim * 0.6);
      const speed = Math.hypot(m.vx, m.vy);
      const tx = m.x - (m.vx / speed) * m.length;
      const ty = m.y - (m.vy / speed) * m.length;
      const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
      g.addColorStop(0, `rgba(255,255,255,${0.9 * alpha})`);
      g.addColorStop(0.12, `rgba(210,225,255,${0.45 * alpha})`);
      g.addColorStop(1, 'rgba(185,214,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = m.width;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.7;
      ctx.drawImage(glowSprite([225, 235, 255]), m.x - 8, m.y - 8, 16, 16);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawVignette(ctx: CanvasRenderingContext2D) {
    if (this.vignette) ctx.drawImage(this.vignette, 0, 0, this.w, this.h);
  }
}
