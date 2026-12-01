import type { Mood, ReactionKind } from '@starfall/shared';
import { Backdrop, type Camera } from './backdrop';
import { approach, clamp, easeInOutCubic, easeOutBack, easeOutCubic, hexToRgb, quad, rgba, type RGB } from './math';
import { contrastSprite, coreSprite, glowSprite, haloSprite, spikeSprite } from './sprites';

/** The minimal view of a moment the renderer needs. */
export interface EngineStar {
  id: string;
  x: number;
  y: number;
  color: string;
  createdAt: number;
  parentId: string | null;
  rootId: string | null;
  echoCount: number;
  reactionTotal: number;
  mine: boolean;
  /** Used only to choose the star's astronomical colour. */
  mood?: Mood;
}

/**
 * Starlight by mood, kept elegant and restrained. The colour the author
 * picked is blended in so no two constellations look identical.
 */
const STARLIGHT: Record<Mood, RGB> = {
  happy: hexToRgb('#FFE6B5'), // warm golden-white
  grateful: hexToRgb('#F2D7A0'), // soft champagne gold
  excited: hexToRgb('#A8D6FF'), // brilliant ice blue
  hopeful: hexToRgb('#BDA6FF'), // luminous violet
  nostalgic: hexToRgb('#FFB2CE'), // soft rose pink
};

export interface DayMarker {
  x: number;
  y: number;
  title: string;
  subtitle: string;
}

export interface EngineCallbacks {
  onSelect?: (id: string | null) => void;
  onHover?: (id: string | null) => void;
  onHoverPosition?: (x: number, y: number, radius: number) => void;
  onVisibleCount?: (n: number) => void;
  onLaunchComplete?: (id: string) => void;
  onUserMove?: () => void;
}

interface Node extends EngineStar {
  rgb: RGB;
  /** The mood colour softened toward starlight white. */
  tone: RGB;
  glow: HTMLCanvasElement;
  core: HTMLCanvasElement;
  halo: HTMLCanvasElement;
  spike: HTMLCanvasElement;
  /** Per-star brightness variation so the moments don't look stamped out. */
  magnitude: number;
  /** Only some stars twinkle; the rest hold steady. */
  twinkles: boolean;
  spikeAngle: number;
  bow: number;
  phase: number;
  breathe: number;
  r: number;
  bornAt: number;
  hidden: boolean;
  hoverT: number;
  focusT: number;
  flash: number;
  alpha: number;
  sx: number;
  sy: number;
  sr: number;
  replayShown: boolean;
}

interface Flight {
  id: string;
  kind: 'launch' | 'streak';
  from: { x: number; y: number };
  ctrl: { x: number; y: number };
  to: { x: number; y: number };
  start: number;
  formDur: number;
  flyDur: number;
  rgb: RGB;
  trail: { x: number; y: number }[];
  focused: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  rgb: RGB;
  drag: number;
  lift: number;
}

interface Ring {
  x: number;
  y: number;
  start: number;
  dur: number;
  rgb: RGB;
  maxR: number;
}

const MIN_ZOOM = 0.22;
const MAX_ZOOM = 3.2;
const DAY = 86_400_000;
const WHITE: RGB = [255, 255, 255];

const nowS = () => performance.now() / 1000;

export class SkyEngine {
  readonly cam: Camera = { x: 0, y: 0, z: 0.85 };
  private target: Camera = { x: 0, y: 0, z: 0.85 };
  private camRate = 4;
  private ctx: CanvasRenderingContext2D;
  private backdrop: Backdrop;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private raf = 0;
  private last = nowS();
  private resizeObs: ResizeObserver;

  private nodes = new Map<string, Node>();
  private links: { child: Node; parent: Node }[] = [];
  private flights: Flight[] = [];
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private markers: DayMarker[] = [];
  private initialized = false;
  private photoAnchored = false;

  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private highlight: Set<string> | null = null;
  private dim = 0;
  private ambientDim = 0;
  private interactive = true;

  private replay: { ids: Set<string>; ghosts: Set<string> } | null = null;

  private pointers = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; t: number; moved: boolean; type: string } | null = null;
  private pinch: { dist: number; midX: number; midY: number } | null = null;
  private vel = { x: 0, y: 0 };
  private lastMove = { x: 0, y: 0, t: 0 };
  private inertia = false;
  private zoomAnchor: { sx: number; sy: number; wx: number; wy: number } | null = null;

  private statsTimer = 0;
  private lastVisible = -1;
  private lastHoverPos = { x: -1, y: -1 };
  private reducedMotion: boolean;

  callbacks: EngineCallbacks = {};

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.backdrop = new Backdrop(this.reducedMotion);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas);
    this.resize();
    this.bindInput();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.unbindInput();
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ data

  setStars(stars: EngineStar[], opts: { animateNew?: boolean } = {}) {
    const t = nowS();
    const seen = new Set<string>();
    for (const s of stars) {
      seen.add(s.id);
      const existing = this.nodes.get(s.id);
      if (existing) {
        const rgbChanged = existing.color !== s.color || existing.mood !== s.mood;
        Object.assign(existing, s);
        if (rgbChanged) this.paint(existing);
        existing.r = this.radiusFor(existing);
        continue;
      }
      const node = this.createNode(s);
      if (!this.initialized) {
        // Opening bloom: stars appear one by one across the first seconds.
        node.bornAt = t + 0.35 + Math.random() * 1.8;
      } else if (opts.animateNew && !this.replay) {
        this.nodes.set(node.id, node);
        this.streakTo(node);
        continue;
      } else {
        node.bornAt = t;
      }
      this.nodes.set(node.id, node);
    }
    for (const id of [...this.nodes.keys()]) if (!seen.has(id)) this.nodes.delete(id);
    this.links = [];
    for (const n of this.nodes.values()) {
      if (!n.parentId) continue;
      const p = this.nodes.get(n.parentId);
      if (p) this.links.push({ child: n, parent: p });
    }
    this.initialized = true;
  }

  setDayMarkers(markers: DayMarker[]) {
    this.markers = markers;
  }

  setSelected(id: string | null) {
    this.selectedId = id;
  }

  setHighlight(ids: Set<string> | null) {
    this.highlight = ids;
  }

  setAmbientDim(v: number) {
    this.ambientDim = clamp(v, 0, 1);
  }

  setInteractive(v: boolean) {
    this.interactive = v;
    if (!v) this.setHover(null);
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ camera

  jumpTo(x: number, y: number, z = this.cam.z) {
    if (!this.photoAnchored) {
      // The first framing of the sky decides where the Milky Way's core sits.
      this.photoAnchored = true;
      this.backdrop.setAnchor(x + 260, y - 120);
    }
    this.zoomAnchor = null;
    this.inertia = false;
    Object.assign(this.cam, { x, y, z });
    Object.assign(this.target, { x, y, z });
  }

  flyTo(x: number, y: number, z = this.target.z, rate = 3.2) {
    this.zoomAnchor = null;
    this.inertia = false;
    this.camRate = rate;
    Object.assign(this.target, { x, y, z: clamp(z, MIN_ZOOM, MAX_ZOOM) });
  }

  /** Centres a star, shifted so it sits beside UI such as the story panel. */
  focusOn(id: string, opts: { zoom?: number; offsetX?: number; offsetY?: number } = {}) {
    const n = this.nodes.get(id);
    if (!n) return;
    const z = clamp(opts.zoom ?? Math.max(this.target.z, 1.35), MIN_ZOOM, MAX_ZOOM);
    this.flyTo(n.x + (opts.offsetX ?? 0) / z, n.y + (opts.offsetY ?? 0) / z, z, 3);
  }

  fitTo(points: { x: number; y: number }[], pad = 120, maxZoom = 1.4, insetBottom = 0) {
    if (!points.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(200, maxY - minY);
    const availH = this.h - insetBottom;
    const z = clamp(Math.min((this.w - pad * 2) / bw, (availH - pad * 2) / bh, maxZoom), MIN_ZOOM, MAX_ZOOM);
    this.flyTo((minX + maxX) / 2, (minY + maxY) / 2 + insetBottom / 2 / z, z, 2.4);
  }

  zoomBy(factor: number) {
    this.setZoomAround(this.w / 2, this.h / 2, this.target.z * factor);
  }

  get viewport() {
    return { w: this.w, h: this.h };
  }

  screenToWorld(sx: number, sy: number) {
    return { x: (sx - this.w / 2) / this.cam.z + this.cam.x, y: (sy - this.h / 2) / this.cam.z + this.cam.y };
  }

  worldToScreen(x: number, y: number) {
    return { x: (x - this.cam.x) * this.cam.z + this.w / 2, y: (y - this.cam.y) * this.cam.z + this.h / 2 };
  }

  getScreenPosition(id: string) {
    const n = this.nodes.get(id);
    return n ? this.worldToScreen(n.x, n.y) : null;
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ effects

  /** The signature moment: a star forms on screen, then flies to its home in the sky. */
  launch(star: EngineStar, from: { x: number; y: number }) {
    const id = star.id;
    let n = this.nodes.get(id);
    if (!n) {
      n = this.createNode(star);
      this.nodes.set(id, n);
    }
    n.hidden = true;
    n.bornAt = Infinity;
    this.flights = this.flights.filter((f) => f.id !== id);
    const start = this.screenToWorld(from.x, from.y);
    const to = { x: n.x, y: n.y };
    const dist = Math.hypot(to.x - start.x, to.y - start.y);
    const dir = to.x >= start.x ? 1 : -1;
    const ctrl = { x: (start.x + to.x) / 2 - dir * dist * 0.18, y: Math.min(start.y, to.y) - dist * 0.32 };
    this.flights.push({ id, kind: 'launch', from: start, ctrl, to, start: nowS(), formDur: 0.85, flyDur: 1.75, rgb: n.rgb, trail: [], focused: false });
  }

  emitReaction(id: string, kind: ReactionKind, color: string) {
    const n = this.nodes.get(id);
    if (!n) return;
    const rgb = hexToRgb(color);
    n.flash = 1;
    const z = this.cam.z;
    const count = 26;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      let vx = 0, vy = 0, lift = 0, drag = 2.2;
      if (kind === 'shine') {
        const sp = (60 + Math.random() * 90) / z;
        vx = Math.cos(a) * sp;
        vy = Math.sin(a) * sp;
        drag = 3;
      } else if (kind === 'warmth') {
        vx = ((Math.random() - 0.5) * 50) / z;
        vy = (-30 - Math.random() * 50) / z;
        lift = -20 / z;
        drag = 1.2;
      } else if (kind === 'metoo') {
        const sp = 70 / z;
        vx = Math.cos(a) * sp;
        vy = Math.sin(a) * sp;
        drag = 1.6;
      } else {
        const sp = (40 + i * 2.5) / z;
        vx = Math.cos(a * 2) * sp * 0.6;
        vy = -Math.abs(Math.sin(a)) * sp - 20 / z;
        lift = -30 / z;
        drag = 1.4;
      }
      this.particles.push({ x: n.x, y: n.y, vx, vy, age: 0, life: 1 + Math.random() * 0.9, size: 1.2 + Math.random() * 1.8, rgb: i % 4 === 0 ? WHITE : rgb, drag, lift });
    }
    this.rings.push({ x: n.x, y: n.y, start: nowS(), dur: 1.1, rgb, maxR: 46 });
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ replay

  setReplay(ids: Set<string> | null, ghosts: Set<string> = new Set()) {
    this.replay = ids ? { ids, ghosts } : null;
    this.flights = this.flights.filter((f) => f.kind === 'launch');
    for (const n of this.nodes.values()) {
      n.replayShown = false;
      if (n.hidden && !this.flights.some((f) => f.id === n.id)) n.hidden = false;
      if (!ids && n.bornAt > nowS() + 5) n.bornAt = nowS();
    }
    this.backdrop.meteorRate = ids ? 1.6 : 1;
  }

  /** Reveals replay stars created up to `time`. With `animate`, new ones arrive as shooting stars. */
  setReplayTime(time: number, animate: boolean) {
    if (!this.replay) return;
    const t = nowS();
    for (const id of this.replay.ids) {
      const n = this.nodes.get(id);
      if (!n) continue;
      const show = n.createdAt <= time;
      if (show && !n.replayShown) {
        n.replayShown = true;
        if (animate) this.streakTo(n);
        else {
          n.hidden = false;
          n.bornAt = t - 2;
        }
      } else if (!show && n.replayShown) {
        n.replayShown = false;
        n.hidden = false;
        this.flights = this.flights.filter((f) => f.id !== id);
      }
    }
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ internals

  private createNode(s: EngineStar): Node {
    const node = {
      ...s,
      phase: Math.random() * Math.PI * 2,
      breathe: 0.5 + Math.random() * 0.8,
      twinkles: Math.random() < 0.35,
      magnitude: 0.85 + Math.random() * 0.3,
      spikeAngle: (Math.random() - 0.5) * 0.35,
      bow: (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.1),
      bornAt: 0,
      hidden: false,
      hoverT: 0,
      focusT: 0,
      flash: 0,
      alpha: 0,
      sx: 0,
      sy: 0,
      sr: 0,
      replayShown: false,
    } as Node;
    this.paint(node);
    node.r = this.radiusFor(node);
    return node;
  }

  private paint(n: Node) {
    const chosen = hexToRgb(n.color);
    const light = n.mood ? STARLIGHT[n.mood] : chosen;
    const mix = (a: RGB, b: RGB, k: number): RGB => [
      Math.round(a[0] * (1 - k) + b[0] * k),
      Math.round(a[1] * (1 - k) + b[1] * k),
      Math.round(a[2] * (1 - k) + b[2] * k),
    ];
    // Glow colour: mood starlight, nudged toward the author's chosen colour.
    n.rgb = n.mood ? mix(light, chosen, 0.25) : chosen;
    // Core tone: the same hue pushed close to white, like a saturated stellar core.
    n.tone = mix(n.rgb, [255, 255, 255], 0.5);
    n.glow = glowSprite(n.rgb);
    n.core = coreSprite(n.tone);
    n.halo = haloSprite(n.rgb);
    n.spike = spikeSprite(n.tone);
  }

  private radiusFor(n: EngineStar) {
    if (n.parentId) return 2.3 + Math.min(n.reactionTotal, 40) / 50;
    return 3.7 + Math.min(n.echoCount, 8) * 0.38 + (Math.min(n.reactionTotal, 90) / 90) * 1.2;
  }

  /** Brighter stars (well-echoed or well-loved) earn delicate diffraction spikes. */
  private isBright(n: Node) {
    return !n.parentId && (n.echoCount >= 2 || n.reactionTotal >= 45);
  }

  private streakTo(n: Node) {
    n.hidden = true;
    n.bornAt = Infinity;
    const angle = -Math.PI / 2 + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6);
    const len = (260 + Math.random() * 200) / this.cam.z;
    const from = { x: n.x + Math.cos(angle) * len, y: n.y + Math.sin(angle) * len };
    const ctrl = { x: (from.x + n.x) / 2 + (Math.random() - 0.5) * len * 0.3, y: (from.y + n.y) / 2 };
    this.flights.push({ id: n.id, kind: 'streak', from, ctrl, to: { x: n.x, y: n.y }, start: nowS(), formDur: 0, flyDur: 0.85 + Math.random() * 0.3, rgb: n.rgb, trail: [], focused: true });
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.backdrop.resize(this.w, this.h);
  }

  private setZoomAround(sx: number, sy: number, z: number) {
    const nz = clamp(z, MIN_ZOOM, MAX_ZOOM);
    const wp = this.screenToWorld(sx, sy);
    this.zoomAnchor = { sx, sy, wx: wp.x, wy: wp.y };
    this.target.z = nz;
    this.inertia = false;
  }

  private setHover(id: string | null) {
    if (id === this.hoveredId) return;
    this.hoveredId = id;
    this.canvas.style.cursor = id ? 'pointer' : 'grab';
    this.callbacks.onHover?.(id);
  }

  private hitTest(sx: number, sy: number, touch: boolean): Node | null {
    let best: Node | null = null;
    let bestD = Infinity;
    for (const n of this.nodes.values()) {
      if (n.hidden || n.alpha < 0.3) continue;
      const d = Math.hypot(n.sx - sx, n.sy - sy);
      const reach = Math.max(n.sr * 2.6, touch ? 22 : 13);
      if (d < reach && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ input

  private onPointerDown = (e: PointerEvent) => {
    if (!this.interactive) return;
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.inertia = false;
    this.vel = { x: 0, y: 0 };
    if (this.pointers.size === 1) {
      this.drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, type: e.pointerType };
      this.lastMove = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.canvas.style.cursor = 'grabbing';
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
      if (this.drag) this.drag.moved = true;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse' && this.interactive) {
        const hit = this.hitTest(e.clientX - rect.left, e.clientY - rect.top, false);
        this.setHover(hit ? hit.id : null);
      }
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (this.pointers.size >= 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const nz = clamp(this.cam.z * (dist / Math.max(1, this.pinch.dist)), MIN_ZOOM, MAX_ZOOM);
      const anchor = this.screenToWorld(midX - rect.left, midY - rect.top);
      this.cam.z = this.target.z = nz;
      this.cam.x = this.target.x = anchor.x - (midX - rect.left - this.w / 2) / nz - (midX - this.pinch.midX) / nz;
      this.cam.y = this.target.y = anchor.y - (midY - rect.top - this.h / 2) / nz - (midY - this.pinch.midY) / nz;
      this.pinch = { dist, midX, midY };
      this.zoomAnchor = null;
      this.callbacks.onUserMove?.();
      return;
    }
    if (!this.drag) return;
    if (!this.drag.moved && Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y) > 5) {
      this.drag.moved = true;
      this.setHover(null);
      this.callbacks.onUserMove?.();
    }
    if (this.drag.moved) {
      this.zoomAnchor = null;
      this.cam.x -= dx / this.cam.z;
      this.cam.y -= dy / this.cam.z;
      this.target.x = this.cam.x;
      this.target.y = this.cam.y;
      this.target.z = this.cam.z;
      const t = performance.now();
      const ddt = Math.max(1, t - this.lastMove.t) / 1000;
      this.vel = { x: (e.clientX - this.lastMove.x) / ddt, y: (e.clientY - this.lastMove.y) / ddt };
      this.lastMove = { x: e.clientX, y: e.clientY, t };
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const wasSingle = this.pointers.size === 1;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (!wasSingle || !this.drag) return;
    const d = this.drag;
    this.drag = null;
    this.canvas.style.cursor = this.hoveredId ? 'pointer' : 'grab';
    if (!d.moved && e.type === 'pointerup' && performance.now() - d.t < 650) {
      const rect = this.canvas.getBoundingClientRect();
      const hit = this.hitTest(e.clientX - rect.left, e.clientY - rect.top, d.type !== 'mouse');
      this.callbacks.onSelect?.(hit ? hit.id : null);
      return;
    }
    if (performance.now() - this.lastMove.t < 80 && Math.hypot(this.vel.x, this.vel.y) > 60) {
      this.inertia = true;
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.interactive) return;
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 400 : 1;
    const delta = clamp(e.deltaY * unit, -240, 240);
    const factor = Math.exp(-delta * (e.ctrlKey ? 0.008 : 0.0016));
    this.setZoomAround(e.clientX - rect.left, e.clientY - rect.top, this.target.z * factor);
    this.callbacks.onUserMove?.();
  };

  private onKey = (e: KeyboardEvent) => {
    if (!this.interactive) return;
    const el = document.activeElement;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable)) return;
    const step = 140 / this.target.z;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      this.flyTo(this.target.x + moves[e.key][0], this.target.y + moves[e.key][1], this.target.z, 6);
    } else if (e.key === '+' || e.key === '=') this.zoomBy(1.25);
    else if (e.key === '-' || e.key === '_') this.zoomBy(0.8);
  };

  private bindInput() {
    const c = this.canvas;
    c.style.touchAction = 'none';
    c.style.cursor = 'grab';
    c.addEventListener('pointerdown', this.onPointerDown);
    c.addEventListener('pointermove', this.onPointerMove);
    c.addEventListener('pointerup', this.onPointerUp);
    c.addEventListener('pointercancel', this.onPointerUp);
    c.addEventListener('pointerleave', this.onLeave);
    c.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKey);
  }

  private onLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !this.pointers.size) this.setHover(null);
  };

  private unbindInput() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onPointerDown);
    c.removeEventListener('pointermove', this.onPointerMove);
    c.removeEventListener('pointerup', this.onPointerUp);
    c.removeEventListener('pointercancel', this.onPointerUp);
    c.removeEventListener('pointerleave', this.onLeave);
    c.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKey);
  }

  // Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€Ã¢â‚¬â€ frame

  private frame = () => {
    const t = nowS();
    const dt = Math.min(0.05, t - this.last);
    this.last = t;
    this.updateCamera(dt);
    this.dim = approach(this.dim, this.selectedId ? 1 : this.ambientDim, 4, dt);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.backdrop.drawBack(ctx, this.cam, t, dt, this.dim);
    this.backdrop.drawStars(ctx, this.cam, t, dt, this.dim);
    // The vignette belongs to the photograph, so it sits beneath every moment star.
    this.backdrop.drawVignette(ctx);
    if (!this.replay) this.drawMarkers(ctx);
    this.updateNodes(dt);
    // Interactive layer: nothing is drawn over it except transient effects.
    this.drawLinks(ctx, t);
    this.drawNodes(ctx, t);
    this.drawFlights(ctx, t);
    this.drawParticles(ctx, t, dt);

    this.statsTimer -= dt;
    if (this.statsTimer <= 0) {
      this.statsTimer = 0.5;
      let visible = 0;
      for (const n of this.nodes.values()) {
        if (!n.hidden && n.alpha > 0.25 && n.sx > -20 && n.sx < this.w + 20 && n.sy > -20 && n.sy < this.h + 20) visible++;
      }
      if (visible !== this.lastVisible) {
        this.lastVisible = visible;
        this.callbacks.onVisibleCount?.(visible);
      }
    }
    if (this.hoveredId) {
      const n = this.nodes.get(this.hoveredId);
      if (n && (Math.abs(n.sx - this.lastHoverPos.x) > 0.3 || Math.abs(n.sy - this.lastHoverPos.y) > 0.3)) {
        this.lastHoverPos = { x: n.sx, y: n.sy };
        this.callbacks.onHoverPosition?.(n.sx, n.sy, n.sr);
      }
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private updateCamera(dt: number) {
    if (this.inertia) {
      this.cam.x -= (this.vel.x * dt) / this.cam.z;
      this.cam.y -= (this.vel.y * dt) / this.cam.z;
      this.target.x = this.cam.x;
      this.target.y = this.cam.y;
      const decay = Math.exp(-4.2 * dt);
      this.vel.x *= decay;
      this.vel.y *= decay;
      if (Math.hypot(this.vel.x, this.vel.y) < 8) this.inertia = false;
    }
    if (this.drag?.moved || this.pinch) return;
    if (this.zoomAnchor) {
      const a = this.zoomAnchor;
      this.cam.z = approach(this.cam.z, this.target.z, 9, dt);
      this.cam.x = this.target.x = a.wx - (a.sx - this.w / 2) / this.cam.z;
      this.cam.y = this.target.y = a.wy - (a.sy - this.h / 2) / this.cam.z;
      if (Math.abs(this.cam.z - this.target.z) < 0.0005) this.zoomAnchor = null;
      return;
    }
    this.cam.x = approach(this.cam.x, this.target.x, this.camRate, dt);
    this.cam.y = approach(this.cam.y, this.target.y, this.camRate, dt);
    this.cam.z = approach(this.cam.z, this.target.z, this.camRate, dt);
  }

  private groupOf(n: EngineStar) {
    return n.rootId ?? n.id;
  }

  private updateNodes(dt: number) {
    const selected = this.selectedId ? this.nodes.get(this.selectedId) : undefined;
    const selectedGroup = selected ? this.groupOf(selected) : null;
    const now = Date.now();
    const zScale = Math.pow(this.cam.z, 0.55);
    for (const n of this.nodes.values()) {
      // Older stars mellow very slightly, but every moment stays bright.
      let a = 1 - Math.min(0.14, ((now - n.createdAt) / DAY) * 0.025);
      if (this.replay) {
        if (!this.replay.ids.has(n.id)) a = this.replay.ghosts.has(n.id) ? 0.2 : 0;
        else if (!n.replayShown) a = 0;
      }
      if (this.highlight && !this.highlight.has(n.id)) a *= 0.14;
      if (selectedGroup && this.groupOf(n) !== selectedGroup) a *= 0.3;
      n.alpha = approach(n.alpha, a, 5, dt);
      n.hoverT = approach(n.hoverT, n.id === this.hoveredId ? 1 : 0, 10, dt);
      n.focusT = approach(n.focusT, n.id === this.selectedId ? 1 : 0, 5, dt);
      n.flash = Math.max(0, n.flash - dt * 1.4);
      const s = this.worldToScreen(n.x, n.y);
      n.sx = s.x;
      n.sy = s.y;
      n.sr = Math.max(n.parentId ? 1.5 : 2.2, n.r * zScale);
    }
  }

  private drawMarkers(ctx: CanvasRenderingContext2D) {
    if (!this.markers.length) return;
    const z = this.cam.z;
    // Day names are quiet signposts, almost part of the photograph.
    const size = clamp(24 * Math.pow(z, 0.6), 14, 40);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    for (const m of this.markers) {
      const s = this.worldToScreen(m.x, m.y);
      if (s.x < -300 || s.x > this.w + 300 || s.y < -80 || s.y > this.h + 80) continue;
      const alpha = 0.26 * (1 - this.dim * 0.8);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#DCDDF2';
      ctx.font = `italic ${size}px "Instrument Serif", Georgia, serif`;
      ctx.fillText(m.title, s.x, s.y);
      ctx.globalAlpha = alpha * 0.75;
      ctx.font = `600 ${Math.max(8.5, size * 0.3)}px Manrope, sans-serif`;
      ctx.fillText(m.subtitle.toUpperCase().split('').join(String.fromCharCode(8202)), s.x, s.y + size * 0.66);
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = 1;
  }

  /**
   * Echo connections: hairline arcs of light with a faint luminous sheath,
   * bowing gently so constellations feel drawn by hand rather than graphed.
   */
  private drawLinks(ctx: CanvasRenderingContext2D, t: number) {
    const selected = this.selectedId ? this.nodes.get(this.selectedId) : undefined;
    const selectedGroup = selected ? this.groupOf(selected) : null;
    const hovered = this.hoveredId ? this.nodes.get(this.hoveredId) : undefined;
    const hoveredGroup = hovered ? this.groupOf(hovered) : null;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const SEGMENTS = 18;
    for (const { child: c, parent: p } of this.links) {
      if (c.hidden || p.hidden || t < c.bornAt || t < p.bornAt) continue;
      const alpha = Math.min(c.alpha, p.alpha);
      if (alpha < 0.02) continue;
      const grow = easeOutCubic(clamp((t - c.bornAt - 0.15) / 1.4, 0, 1));
      if (grow <= 0) continue;
      const group = this.groupOf(c);
      const active = selectedGroup !== null && group === selectedGroup;
      const warm = !active && hoveredGroup !== null && group === hoveredGroup;
      const dx = c.sx - p.sx;
      const dy = c.sy - p.sy;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const ux = dx / len;
      const uy = dy / len;
      // Lines stop short of each star's glow so they never compete with it.
      const gapP = p.sr * 2.8 + 3;
      const gapC = c.sr * 2.8 + 3;
      if (len < gapP + gapC + 4) continue;
      const x1 = p.sx + ux * gapP;
      const y1 = p.sy + uy * gapP;
      const x2 = c.sx - ux * gapC;
      const y2 = c.sy - uy * gapC;
      if (Math.max(x1, x2) < -40 || Math.min(x1, x2) > this.w + 40 || Math.max(y1, y2) < -40 || Math.min(y1, y2) > this.h + 40) continue;
      const span = len - gapP - gapC;
      // Control point: a gentle bow perpendicular to the chord.
      const cx = (x1 + x2) / 2 - uy * span * c.bow;
      const cy = (y1 + y2) / 2 + ux * span * c.bow;

      // Quiet at rest, clearer when their constellation is hovered or selected.
      const strength = active ? 0.8 : warm ? 0.48 : 0.22;
      const g = ctx.createLinearGradient(x1, y1, x2, y2);
      g.addColorStop(0, rgba(p.tone, alpha * strength));
      g.addColorStop(0.5, rgba(c.rgb, alpha * strength * 0.8));
      g.addColorStop(1, rgba(c.tone, alpha * strength * 0.55));
      ctx.strokeStyle = g;

      const steps = Math.max(2, Math.ceil(SEGMENTS * grow));
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        for (let i = 1; i <= steps; i++) {
          const k = (i / steps) * grow;
          const q = quad({ x: x1, y: y1 }, { x: cx, y: cy }, { x: x2, y: y2 }, k);
          ctx.lineTo(q.x, q.y);
        }
      };
      path();
      ctx.globalAlpha = active ? 0.22 : 0.08;
      ctx.lineWidth = active ? 3 : 2.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = active ? 0.8 : 0.55;
      ctx.stroke();

      if (active && grow >= 1 && !this.reducedMotion) {
        // A mote of light travels outward along the constellation.
        const k = (t * 0.32 + (c.phase % 1)) % 1;
        const q = quad({ x: x1, y: y1 }, { x: cx, y: cy }, { x: x2, y: y2 }, k);
        ctx.globalAlpha = alpha * Math.sin(k * Math.PI) * 0.7;
        ctx.drawImage(c.core, q.x - 5, q.y - 5, 10, 10);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * Moment stars, layered like a bright star through a telescope:
   * local contrast â†’ wide atmospheric scatter â†’ coloured glow â†’ spikes â†’
   * white-hot core â†’ a pinpoint drawn last so it stays razor sharp.
   */
  private drawNodes(ctx: CanvasRenderingContext2D, t: number) {
    const margin = 160;
    const shadow = contrastSprite();
    for (const n of this.nodes.values()) {
      if (n.hidden || t < n.bornAt || n.alpha < 0.01) continue;
      if (n.sx < -margin || n.sx > this.w + margin || n.sy < -margin || n.sy > this.h + margin) continue;
      const age = t - n.bornAt;
      const birth = age < 1.1 ? easeOutBack(clamp(age / 1.1, 0, 1)) : 1;
      const birthFlash = age < 1.6 ? 1 - age / 1.6 : 0;
      // Only a share of stars twinkle, and only gently.
      const twinkle = n.twinkles && !this.reducedMotion ? Math.sin(t * n.breathe + n.phase) * 0.5 + Math.sin(t * n.breathe * 2.7 + n.phase) * 0.18 : 0;
      const isEcho = !!n.parentId;
      const matched = this.highlight?.has(n.id) ?? false;
      const pulse = n.focusT > 0.02 && !this.reducedMotion ? 0.5 + 0.5 * Math.sin(t * 2.2) : 0;
      // Size grows only a little on hover/selection; brightness carries the emphasis.
      const R = n.sr * birth * (1 + n.hoverT * 0.14 + n.focusT * 0.18);
      const a = n.alpha;
      const mag = n.magnitude * (isEcho ? 0.85 : 1);
      const lum = mag * (1 + n.hoverT * 0.45 + n.focusT * 0.8 + n.flash * 0.6 + birthFlash * 0.9 + (matched ? 0.25 : 0) + twinkle * 0.06);

      // 0. Local contrast so the star reads even over the bright galactic core.
      ctx.globalCompositeOperation = 'source-over';
      const D = R * (isEcho ? 8 : 10);
      ctx.globalAlpha = clamp(a * 0.55, 0, 1);
      ctx.drawImage(shadow, n.sx - D / 2, n.sy - D / 2, D, D);

      ctx.globalCompositeOperation = 'lighter';

      // 1. Wide atmospheric scatter.
      const A = R * (isEcho ? 18 : 26) * (1 + n.hoverT * 0.18 + n.focusT * 0.45 + birthFlash * 0.6 + pulse * 0.08);
      ctx.globalAlpha = clamp(a * 0.42 * lum, 0, 1);
      ctx.drawImage(n.halo, n.sx - A / 2, n.sy - A / 2, A, A);

      // 2. Coloured radial glow.
      const G = R * (isEcho ? 8 : 10) * (1 + n.hoverT * 0.15 + n.focusT * 0.3);
      ctx.globalAlpha = clamp(a * 0.75 * lum, 0, 1);
      ctx.drawImage(n.glow, n.sx - G / 2, n.sy - G / 2, G, G);

      // 3. Delicate diffraction spikes for the brightest stars and any you focus on.
      const spikeWeight = (this.isBright(n) ? 0.6 : 0) + n.focusT * 0.75 + n.hoverT * 0.3;
      if (spikeWeight > 0.02) {
        const S = R * (isEcho ? 13 : 17 + Math.min(n.echoCount, 8) * 1.6) * (1 + n.focusT * 0.45);
        ctx.save();
        ctx.translate(n.sx, n.sy);
        ctx.rotate(n.spikeAngle);
        ctx.globalAlpha = clamp(a * spikeWeight * (0.62 + twinkle * 0.08), 0, 1);
        ctx.drawImage(n.spike, -S / 2, -S / 2, S, S);
        ctx.restore();
      }

      // 4. White-hot core bloom, drawn twice when selected for exceptional luminosity.
      const C = R * (isEcho ? 4 : 5) * (1 + n.hoverT * 0.15 + n.focusT * 0.25);
      ctx.globalAlpha = clamp(a * Math.min(lum, 1.25), 0, 1);
      ctx.drawImage(n.core, n.sx - C / 2, n.sy - C / 2, C, C);
      if (n.focusT > 0.02 || n.hoverT > 0.02) {
        ctx.globalAlpha = clamp(a * (n.focusT * 0.8 + n.hoverT * 0.4), 0, 1);
        ctx.drawImage(n.core, n.sx - C * 0.4, n.sy - C * 0.4, C * 0.8, C * 0.8);
      }

      // 5. The pinpoint: crisp, opaque and tiny, drawn last.
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(n.sx, n.sy, Math.max(isEcho ? 0.9 : 1.15, R * (isEcho ? 0.22 : 0.27)), 0, Math.PI * 2);
      ctx.fill();

      // Your own stars carry a tiny orbiting companion, nothing more.
      if (n.mine) {
        const orbit = R * 3.2 + 6;
        const oa = t * 0.5 + n.phase;
        ctx.globalAlpha = a * 0.1;
        ctx.strokeStyle = rgba(n.tone, 1);
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, orbit, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = a * 0.85;
        ctx.beginPath();
        ctx.arc(n.sx + Math.cos(oa) * orbit, n.sy + Math.sin(oa) * orbit, 1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Selection: a soft expanding pulse of light plus one hairline ripple.
      if (n.focusT > 0.02 && !this.reducedMotion) {
        const p = (t * 0.32) % 1;
        ctx.globalCompositeOperation = 'lighter';
        const P = R * (6 + p * 30);
        ctx.globalAlpha = n.focusT * (1 - p) * (1 - p) * 0.35;
        ctx.drawImage(n.halo, n.sx - P / 2, n.sy - P / 2, P, P);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = n.focusT * (1 - p) * 0.24;
        ctx.strokeStyle = rgba(n.tone, 1);
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, R * (3 + p * 10), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawFlights(ctx: CanvasRenderingContext2D, t: number) {
    if (!this.flights.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      const el = t - f.start;
      const big = f.kind === 'launch';
      if (el < f.formDur) {
        // A luminous seed gathers itself before take-off.
        const p = easeOutCubic(el / f.formDur);
        const s = this.worldToScreen(f.from.x, f.from.y);
        const size = 10 + p * 70;
        ctx.globalAlpha = 0.4 + p * 0.6;
        ctx.drawImage(glowSprite(f.rgb), s.x - size / 2, s.y - size / 2, size, size);
        if (Math.random() < 0.9) {
          const a = Math.random() * Math.PI * 2;
          const d = (60 + Math.random() * 50) / this.cam.z;
          this.particles.push({
            x: f.from.x + Math.cos(a) * d,
            y: f.from.y + Math.sin(a) * d,
            vx: (-Math.cos(a) * d) / 0.45,
            vy: (-Math.sin(a) * d) / 0.45,
            age: 0,
            life: 0.45,
            size: 1.4 + Math.random(),
            rgb: Math.random() < 0.5 ? WHITE : f.rgb,
            drag: 0,
            lift: 0,
          });
        }
        continue;
      }
      if (big && !f.focused) {
        f.focused = true;
        const s = this.worldToScreen(f.to.x, f.to.y);
        const m = 90;
        if (s.x < m || s.x > this.w - m || s.y < m || s.y > this.h - m - 80) this.flyTo(f.to.x, f.to.y, Math.max(this.target.z, 0.9), 1.8);
      }
      const raw = clamp((el - f.formDur) / f.flyDur, 0, 1);
      const p = big ? easeInOutCubic(raw) : easeOutCubic(raw);
      const pos = quad(f.from, f.ctrl, f.to, p);
      f.trail.push(pos);
      if (f.trail.length > (big ? 34 : 20)) f.trail.shift();

      // Tapered luminous trail
      for (let k = 1; k < f.trail.length; k++) {
        const a = this.worldToScreen(f.trail[k - 1].x, f.trail[k - 1].y);
        const b = this.worldToScreen(f.trail[k].x, f.trail[k].y);
        const q = k / f.trail.length;
        ctx.globalAlpha = q * q * (big ? 0.9 : 0.7);
        ctx.strokeStyle = rgba(k > f.trail.length - 4 ? WHITE : f.rgb, 1);
        ctx.lineWidth = (big ? 4 : 2.2) * q;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      const head = this.worldToScreen(pos.x, pos.y);
      const hs = big ? 56 : 30;
      ctx.globalAlpha = 1;
      ctx.drawImage(glowSprite(f.rgb), head.x - hs / 2, head.y - hs / 2, hs, hs);
      ctx.drawImage(glowSprite(WHITE), head.x - hs / 6, head.y - hs / 6, hs / 3, hs / 3);

      const emit = big ? 3 : 1;
      for (let k = 0; k < emit; k++) {
        this.particles.push({
          x: pos.x,
          y: pos.y,
          vx: ((Math.random() - 0.5) * 40) / this.cam.z,
          vy: ((Math.random() - 0.5) * 40 + 10) / this.cam.z,
          age: 0,
          life: 0.6 + Math.random() * (big ? 1.1 : 0.5),
          size: 0.8 + Math.random() * (big ? 2 : 1.2),
          rgb: Math.random() < 0.3 ? WHITE : f.rgb,
          drag: 1.5,
          lift: 6 / this.cam.z,
        });
      }

      if (raw >= 1) {
        this.flights.splice(i, 1);
        const n = this.nodes.get(f.id);
        if (n) {
          n.hidden = false;
          n.bornAt = t;
          n.alpha = Math.max(n.alpha, 0.6);
        }
        const burst = big ? 40 : 12;
        for (let k = 0; k < burst; k++) {
          const a = Math.random() * Math.PI * 2;
          const sp = ((big ? 40 : 20) + Math.random() * (big ? 160 : 60)) / this.cam.z;
          this.particles.push({
            x: f.to.x,
            y: f.to.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            age: 0,
            life: 0.8 + Math.random() * (big ? 1.2 : 0.5),
            size: 1 + Math.random() * (big ? 2.4 : 1.2),
            rgb: k % 3 === 0 ? WHITE : f.rgb,
            drag: 2.4,
            lift: 0,
          });
        }
        this.rings.push({ x: f.to.x, y: f.to.y, start: t, dur: big ? 1.6 : 0.9, rgb: f.rgb, maxR: big ? 120 : 40 });
        if (big) {
          this.rings.push({ x: f.to.x, y: f.to.y, start: t + 0.18, dur: 1.9, rgb: WHITE, maxR: 70 });
          this.callbacks.onLaunchComplete?.(f.id);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawParticles(ctx: CanvasRenderingContext2D, t: number, dt: number) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      const decay = Math.exp(-p.drag * dt);
      p.vx *= decay;
      p.vy = p.vy * decay + p.lift * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const s = this.worldToScreen(p.x, p.y);
      if (s.x < -20 || s.x > this.w + 20 || s.y < -20 || s.y > this.h + 20) continue;
      const k = p.age / p.life;
      const size = p.size * 5 * (1 - k * 0.5);
      ctx.globalAlpha = (1 - k) * (k < 0.1 ? k * 10 : 1);
      ctx.drawImage(glowSprite(p.rgb), s.x - size / 2, s.y - size / 2, size, size);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const k = (t - r.start) / r.dur;
      if (k < 0) continue;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const s = this.worldToScreen(r.x, r.y);
      ctx.globalAlpha = (1 - k) * 0.4;
      ctx.strokeStyle = rgba(r.rgb, 1);
      ctx.lineWidth = 0.9 * (1 - k) + 0.35;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 6 + easeOutCubic(k) * r.maxR * Math.pow(this.cam.z, 0.5), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
