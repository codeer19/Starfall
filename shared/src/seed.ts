import { emptyReactions, MOOD_MAP, MAX_ECHO_LENGTH, MAX_MOMENT_LENGTH, MOODS, REACTIONS } from './constants';
import { placeEcho, placeRoot } from './layout';
import { LIVE_ECHOES, LIVE_MOMENTS, NAMES, SEED_THREADS, type SeedEcho } from './seedContent';
import type { Moment, MomentDraft, Mood, User } from './types';
import { createRng, dayStart, dayNumber, makeId, pick, type Rng } from './util';

const MOOD_IDS = new Set(MOODS.map((m) => m.id));
const HEX = /^#[0-9a-f]{6}$/i;

/** Validates untrusted input. Returns an error message or null. */
export function validateDraft(d: Partial<MomentDraft>): string | null {
  if (typeof d.text !== 'string') return 'Write a moment first.';
  const text = d.text.trim();
  const max = d.parentId ? MAX_ECHO_LENGTH : MAX_MOMENT_LENGTH;
  if (text.length < 2) return 'Your moment is a little too short.';
  if (text.length > max) return `Keep it under ${max} characters.`;
  if (!d.mood || !MOOD_IDS.has(d.mood)) return 'Choose a mood.';
  if (typeof d.color !== 'string' || !HEX.test(d.color)) return 'Choose a star colour.';
  if (d.parentId !== null && d.parentId !== undefined && typeof d.parentId !== 'string') return 'Invalid echo target.';
  return null;
}

/** Turns a draft into a positioned star. Throws if the parent does not exist. */
export function materialize(draft: MomentDraft, user: User, existing: readonly Moment[], now = Date.now(), rng: Rng = Math.random): Moment {
  const parent = draft.parentId ? existing.find((m) => m.id === draft.parentId) : undefined;
  if (draft.parentId && !parent) throw new Error('That star has drifted away.');
  const pos = parent ? placeEcho(existing, parent, rng) : placeRoot(existing, now, rng);
  return {
    id: makeId(parent ? 'e' : 'm'),
    text: draft.text.trim(),
    mood: draft.mood,
    color: draft.color,
    authorId: user.id,
    authorName: draft.anonymous ? 'Anonymous' : user.name.trim().slice(0, 32) || 'Stargazer',
    anonymous: !!draft.anonymous,
    createdAt: now,
    parentId: parent ? parent.id : null,
    rootId: parent ? parent.rootId ?? parent.id : null,
    x: Math.round(pos.x * 10) / 10,
    y: Math.round(pos.y * 10) / 10,
    reactions: emptyReactions(),
  };
}

function seedReactions(rng: Rng, weight: number) {
  const r = emptyReactions();
  for (const info of REACTIONS) r[info.id] = Math.floor(rng() * rng() * 28 * weight);
  return r;
}

/** Builds a believable week of sky relative to `now`. Deterministic per call-site seed. */
export function generateSeed(now = Date.now(), seed = 20261201): Moment[] {
  const rng = createRng(seed);
  const out: Moment[] = [];
  const today = dayNumber(now);

  const author = (): { authorId: string; authorName: string; anonymous: boolean } => {
    if (rng() < 0.22) return { authorId: 'seed_anon_' + Math.floor(rng() * 1e6), authorName: 'Anonymous', anonymous: true };
    const name = pick(rng, NAMES);
    return { authorId: 'seed_' + name.toLowerCase(), authorName: name, anonymous: false };
  };

  const addEchoes = (parent: Moment, echoes: SeedEcho[] | undefined, root: Moment) => {
    if (!echoes) return;
    for (const e of echoes) {
      const delay = (12 + rng() * 260) * 60 * 1000;
      const createdAt = Math.min(now - 60_000 * (1 + rng() * 6), parent.createdAt + delay);
      if (createdAt <= parent.createdAt) continue;
      const mood: Mood = e.mood ?? parent.mood;
      const pos = placeEcho(out, parent, rng);
      const m: Moment = {
        id: makeId('e'),
        text: e.text,
        mood,
        color: MOOD_MAP[mood].color,
        ...author(),
        createdAt,
        parentId: parent.id,
        rootId: root.id,
        x: pos.x,
        y: pos.y,
        reactions: seedReactions(rng, 0.4),
      };
      out.push(m);
      addEchoes(m, e.echoes, root);
    }
  };

  for (const t of SEED_THREADS) {
    const day = today - t.day;
    let createdAt = dayStart(day) + (t.hour + rng()) * 3600_000;
    if (createdAt > now - 5 * 60_000) {
      // Today's later moments are spread across the hours that have actually passed.
      const start = dayStart(today);
      const elapsed = Math.max(now - start - 10 * 60_000, 60_000);
      createdAt = start + elapsed * (0.15 + rng() * 0.8);
      if (createdAt > now) createdAt = now - 10 * 60_000;
    }
    const color = rng() < 0.85 ? MOOD_MAP[t.mood].color : pick(rng, ['#A6F0DA', '#F4F2FF']);
    const pos = placeRoot(out, createdAt, rng);
    const root: Moment = {
      id: makeId('m'),
      text: t.text,
      mood: t.mood,
      color,
      ...author(),
      createdAt,
      parentId: null,
      rootId: null,
      x: pos.x,
      y: pos.y,
      reactions: seedReactions(rng, 1),
    };
    out.push(root);
    addEchoes(root, t.echoes, root);
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}

export interface SimulatedActivity {
  draft: MomentDraft;
  user: User;
}

/**
 * Picks something a visitor might plausibly post next. Echoes on the given
 * user's own stars are favoured so demos feel responsive.
 */
export function simulateActivity(moments: readonly Moment[], rng: Rng = Math.random, favourAuthorId?: string): SimulatedActivity {
  const name = pick(rng, NAMES);
  const user = { id: 'visitor_' + name.toLowerCase(), name };
  const anonymous = rng() < 0.2;
  const recent = moments.filter((m) => Date.now() - m.createdAt < 3 * 86400_000);
  const mine = favourAuthorId ? moments.filter((m) => m.authorId === favourAuthorId) : [];
  const unanswered = mine.filter((m) => !moments.some((c) => c.parentId === m.id && c.authorId.startsWith('visitor_')));

  if (unanswered.length && rng() < 0.85) {
    const target = unanswered[unanswered.length - 1];
    const e = pick(rng, LIVE_ECHOES);
    return { user, draft: { text: e.text, mood: e.mood, color: MOOD_MAP[e.mood].color, anonymous, parentId: target.id } };
  }
  if (recent.length && rng() < 0.45) {
    const target = pick(rng, recent);
    const e = pick(rng, LIVE_ECHOES);
    return { user, draft: { text: e.text, mood: e.mood, color: MOOD_MAP[e.mood].color, anonymous, parentId: target.id } };
  }
  const used = new Set(moments.map((m) => m.text));
  const fresh = LIVE_MOMENTS.filter((m) => !used.has(m.text));
  const m = fresh.length ? pick(rng, fresh) : pick(rng, LIVE_MOMENTS);
  return { user, draft: { text: m.text, mood: m.mood, color: MOOD_MAP[m.mood].color, anonymous, parentId: null } };
}
