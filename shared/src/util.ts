import { DAY_MS } from './constants';

export type Rng = () => number;

/** Small deterministic PRNG (mulberry32). */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T,>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length) % list.length];

let counter = 0;
/** Collision-resistant id that works outside secure contexts. */
export function makeId(prefix = 's'): string {
  counter = (counter + 1) % 1679616;
  return (
    prefix +
    '_' +
    Date.now().toString(36) +
    counter.toString(36).padStart(4, '0') +
    Math.floor(Math.random() * 1e9).toString(36)
  );
}

/** Local calendar day number (days since the Unix epoch in local time). */
export function dayNumber(ts: number): number {
  const d = new Date(ts);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

/** Local midnight timestamp for a given day number. */
export function dayStart(day: number): number {
  const d = new Date(day * DAY_MS);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
}

/** Fraction of the local day that has elapsed at `ts` (0..1). */
export function dayFraction(ts: number): number {
  const start = dayStart(dayNumber(ts));
  return Math.min(1, Math.max(0, (ts - start) / DAY_MS));
}
