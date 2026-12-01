export type Mood = 'happy' | 'grateful' | 'excited' | 'hopeful' | 'nostalgic';

export type ReactionKind = 'shine' | 'warmth' | 'metoo' | 'wish';

export type Reactions = Record<ReactionKind, number>;

/**
 * A moment is a star. Original moments have `parentId === null`.
 * Echoes point at the star they answer (`parentId`) and at the
 * original moment that started the constellation (`rootId`).
 */
export interface Moment {
  id: string;
  text: string;
  mood: Mood;
  color: string;
  authorId: string;
  authorName: string;
  anonymous: boolean;
  createdAt: number;
  parentId: string | null;
  rootId: string | null;
  /** World coordinates in the sky. */
  x: number;
  y: number;
  reactions: Reactions;
}

export interface MomentDraft {
  text: string;
  mood: Mood;
  color: string;
  anonymous: boolean;
  parentId: string | null;
}

export interface User {
  id: string;
  name: string;
}

/** Events sent over the socket. */
export interface ServerToClientEvents {
  'moment:created': (m: Moment) => void;
  'moment:reacted': (p: { id: string; kind: ReactionKind; reactions: Reactions }) => void;
  'presence': (p: { online: number }) => void;
}

export interface ClientToServerEvents {
  hello: (p: { userId: string }) => void;
}
