import { DAY_REGION_HEIGHT, DAY_REGION_WIDTH } from './constants';
import type { Moment } from './types';
import { dayFraction, dayNumber, type Rng } from './util';

/** Anchor so world coordinates stay small: day 0 of the sky is 1 Jan 2026. */
const BASE_DAY = dayNumber(new Date(2026, 0, 1).getTime());

export function dayRegionCenter(day: number): { x: number; y: number } {
  return { x: (day - BASE_DAY) * DAY_REGION_WIDTH, y: 0 };
}

const ROOT_SPACING = 165;
const ECHO_SPACING = 58;

type Point = { x: number; y: number };

function minDistance(p: Point, others: readonly Point[]): number {
  let best = Infinity;
  for (const o of others) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Original moments live in their day's region. Within a day, time flows
 * west to east, so panning left in the sky literally travels back in time.
 */
export function placeRoot(existing: readonly Point[], createdAt: number, rng: Rng): Point {
  const center = dayRegionCenter(dayNumber(createdAt));
  const usableW = DAY_REGION_WIDTH * 0.84;
  const usableH = DAY_REGION_HEIGHT * 0.8;
  const baseX = center.x - usableW / 2 + dayFraction(createdAt) * usableW;
  const nearby = existing.filter((p) => Math.abs(p.x - baseX) < DAY_REGION_WIDTH && Math.abs(p.y) < DAY_REGION_HEIGHT * 1.5);

  let best: Point = { x: baseX, y: (rng() - 0.5) * usableH };
  let bestScore = -Infinity;
  for (let i = 0; i < 48; i++) {
    const spread = 140 + i * 9;
    const candidate = {
      x: baseX + (rng() - 0.5) * 2 * spread,
      y: (rng() - 0.5) * usableH * (1 + i / 90),
    };
    const d = minDistance(candidate, nearby);
    if (d >= ROOT_SPACING) return candidate;
    if (d > bestScore) {
      bestScore = d;
      best = candidate;
    }
  }
  return best;
}

/**
 * Echo stars branch away from the star they answer, so constellations
 * grow outward like branches instead of piling up.
 */
export function placeEcho(existing: readonly Moment[], parent: Moment, rng: Rng): Point {
  const grand = parent.parentId ? existing.find((m) => m.id === parent.parentId) : undefined;
  const siblings = existing.filter((m) => m.parentId === parent.id).length;
  const outward = grand ? Math.atan2(parent.y - grand.y, parent.x - grand.x) : rng() * Math.PI * 2;
  const golden = 2.39996;
  const baseAngle = grand ? outward + (siblings % 2 === 0 ? 1 : -1) * Math.ceil(siblings / 2) * 0.55 : outward + siblings * golden;
  const baseDist = grand ? 78 : 96;
  const nearby = existing.filter((m) => Math.abs(m.x - parent.x) < 400 && Math.abs(m.y - parent.y) < 400);

  let best: Point = { x: parent.x + Math.cos(baseAngle) * baseDist, y: parent.y + Math.sin(baseAngle) * baseDist };
  let bestScore = -Infinity;
  for (let i = 0; i < 40; i++) {
    const swing = (i === 0 ? 0 : (rng() - 0.5) * Math.min(Math.PI * 2, 0.5 + i * 0.18));
    const angle = baseAngle + swing;
    const dist = baseDist + rng() * 34 + i * 1.5;
    const candidate = { x: parent.x + Math.cos(angle) * dist, y: parent.y + Math.sin(angle) * dist };
    const d = minDistance(candidate, nearby);
    if (d >= ECHO_SPACING) return candidate;
    if (d > bestScore) {
      bestScore = d;
      best = candidate;
    }
  }
  return best;
}
