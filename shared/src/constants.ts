import type { Mood, ReactionKind, Reactions } from './types';

export interface MoodInfo {
  id: Mood;
  label: string;
  color: string;
  /** A short phrase used in summaries and empty states. */
  phrase: string;
}

export const MOODS: MoodInfo[] = [
  { id: 'happy', label: 'Happy', color: '#FFDFA0', phrase: 'pure joy' },
  { id: 'grateful', label: 'Grateful', color: '#FF91C8', phrase: 'quiet thanks' },
  { id: 'excited', label: 'Excited', color: '#FFB48F', phrase: 'bright sparks' },
  { id: 'hopeful', label: 'Hopeful', color: '#B9D6FF', phrase: 'new beginnings' },
  { id: 'nostalgic', label: 'Nostalgic', color: '#B6A6FF', phrase: 'old warm light' },
];

export const MOOD_MAP: Record<Mood, MoodInfo> = Object.fromEntries(MOODS.map((m) => [m.id, m])) as Record<
  Mood,
  MoodInfo
>;

/** Colours offered in the star colour selector. */
export const STAR_COLORS: { id: string; label: string; color: string }[] = [
  { id: 'gold', label: 'Golden hour', color: '#FFDFA0' },
  { id: 'rose', label: 'Rose', color: '#FF91C8' },
  { id: 'ember', label: 'Ember', color: '#FFB48F' },
  { id: 'ice', label: 'Starlight', color: '#B9D6FF' },
  { id: 'violet', label: 'Nebula', color: '#B6A6FF' },
  { id: 'mint', label: 'Aurora', color: '#A6F0DA' },
  { id: 'pearl', label: 'Pearl', color: '#F4F2FF' },
];

export interface ReactionInfo {
  id: ReactionKind;
  label: string;
  color: string;
}

export const REACTIONS: ReactionInfo[] = [
  { id: 'shine', label: 'Shine', color: '#FFDFA0' },
  { id: 'warmth', label: 'Warmth', color: '#FF91C8' },
  { id: 'metoo', label: 'Me too', color: '#B9D6FF' },
  { id: 'wish', label: 'Make a wish', color: '#B6A6FF' },
];

export const emptyReactions = (): Reactions => ({ shine: 0, warmth: 0, metoo: 0, wish: 0 });

export const MAX_MOMENT_LENGTH = 280;
export const MAX_ECHO_LENGTH = 200;

/** Each calendar day owns a region of the sky; older days drift west. */
export const DAY_REGION_WIDTH = 2000;
export const DAY_REGION_HEIGHT = 1300;
export const DAY_MS = 24 * 60 * 60 * 1000;
