import { useSyncExternalStore } from 'react';
import { MOOD_MAP, type Moment, type MomentDraft, type ReactionKind, type User } from '@starfall/shared';
import { detectBackend, type Backend } from './backend';
import { toast } from './toasts';

export interface SkyNotification {
  id: string;
  momentId: string;
  parentId: string;
  text: string;
  authorName: string;
  color: string;
  createdAt: number;
  read: boolean;
}

export interface SkyState {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  mode: 'local' | 'live';
  moments: Moment[];
  byId: Map<string, Moment>;
  /** Direct children per star id. */
  children: Map<string, Moment[]>;
  user: User;
  myReactions: Record<string, ReactionKind[]>;
  /** Ids of stars released from this device (anonymous stars hide their author). */
  mineIds: Set<string>;
  notifications: SkyNotification[];
  online: number;
}

const USER_KEY = 'starfall:user';
const REACT_KEY = 'starfall:reactions';
const NOTE_KEY = 'starfall:notifications';
const MINE_KEY = 'starfall:mine';
const SKY_NAMES = ['Lyra', 'Vega', 'Orion', 'Altair', 'Juno', 'Cassia', 'Rigel', 'Elara', 'Selene', 'Atlas'];

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function loadUser(): User {
  const u = readJSON<User | null>(USER_KEY, null);
  if (u && typeof u.id === 'string' && typeof u.name === 'string') return u;
  const fresh = {
    id: 'u_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
    name: SKY_NAMES[Math.floor(Math.random() * SKY_NAMES.length)],
  };
  writeJSON(USER_KEY, fresh);
  return fresh;
}

function index(moments: Moment[]) {
  const byId = new Map<string, Moment>();
  const children = new Map<string, Moment[]>();
  for (const m of moments) byId.set(m.id, m);
  for (const m of moments) {
    if (!m.parentId) continue;
    const list = children.get(m.parentId);
    if (list) list.push(m);
    else children.set(m.parentId, [m]);
  }
  return { byId, children };
}

type CreatedListener = (m: Moment, source: 'self' | 'remote') => void;

class SkyStore {
  private state: SkyState;
  private listeners = new Set<() => void>();
  private createdListeners = new Set<CreatedListener>();
  private backend: Backend | null = null;
  private pendingCreates = 0;
  private held: Moment[] = [];
  private unsubscribe: (() => void) | null = null;

  constructor() {
    const user = loadUser();
    this.state = {
      status: 'loading',
      error: null,
      mode: 'local',
      moments: [],
      byId: new Map(),
      children: new Map(),
      user,
      myReactions: readJSON(REACT_KEY, {}),
      mineIds: new Set(readJSON<string[]>(MINE_KEY, [])),
      notifications: readJSON(NOTE_KEY, []),
      online: 0,
    };
  }

  getState = () => this.state;

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  /** Fires whenever a new star joins the sky. */
  onCreated(l: CreatedListener) {
    this.createdListeners.add(l);
    return () => {
      this.createdListeners.delete(l);
    };
  }

  private set(patch: Partial<SkyState>) {
    this.state = { ...this.state, ...patch };
    if (patch.moments) Object.assign(this.state, index(patch.moments));
    this.listeners.forEach((l) => l());
  }

  private initPromise: Promise<void> | null = null;

  init() {
    this.initPromise ??= this.connect();
    return this.initPromise;
  }

  private async connect() {
    this.set({ status: 'loading', error: null });
    try {
      const backend = await detectBackend(() => this.state.user);
      this.backend = backend;
      const moments = await backend.load();
      this.set({ status: 'ready', mode: backend.mode, moments: [...moments].sort((a, b) => a.createdAt - b.createdAt) });
      this.unsubscribe = backend.subscribe({
        onCreated: (m) => this.receive(m),
        onReacted: (id, reactions) => {
          const target = this.state.byId.get(id);
          if (!target) return;
          this.set({ moments: this.state.moments.map((x) => (x.id === id ? { ...x, reactions } : x)) });
        },
        onPresence: (online) => this.set({ online }),
      });
    } catch (err) {
      this.backend = null;
      this.initPromise = null;
      this.set({ status: 'error', error: (err as Error).message || 'The sky could not be reached.' });
    }
  }

  async retry() {
    this.unsubscribe?.();
    this.backend = null;
    this.initPromise = null;
    await this.init();
  }

  private receive(m: Moment) {
    if (this.state.byId.has(m.id)) return;
    // Our own creations come back over the socket too. Hold socket arrivals while a
    // create is in flight so the POST response can claim its star for the launch animation.
    if (this.pendingCreates > 0) {
      this.held.push(m);
      return;
    }
    this.set({ moments: [...this.state.moments, m] });
    this.createdListeners.forEach((l) => l(m, 'remote'));
    const parent = m.parentId ? this.state.byId.get(m.parentId) : undefined;
    if (parent && this.isMine(parent) && !this.isMine(m)) {
      const note: SkyNotification = {
        id: 'n_' + m.id,
        momentId: m.id,
        parentId: parent.id,
        text: m.text,
        authorName: m.authorName,
        color: m.color,
        createdAt: m.createdAt,
        read: false,
      };
      const notifications = [note, ...this.state.notifications].slice(0, 30);
      writeJSON(NOTE_KEY, notifications);
      this.set({ notifications });
    }
  }

  /**
   * Creates a star. `beforeCommit` runs before React sees the new state so the
   * renderer can claim the star for its launch animation first.
   */
  async create(draft: MomentDraft, beforeCommit?: (m: Moment) => void): Promise<Moment> {
    if (!this.backend) throw new Error('The sky is still forming. Try again in a moment.');
    this.pendingCreates++;
    try {
      const m = await this.backend.create(draft, this.state.user);
      const mineIds = new Set(this.state.mineIds).add(m.id);
      writeJSON(MINE_KEY, [...mineIds]);
      if (!this.state.byId.has(m.id)) {
        beforeCommit?.(m);
        this.set({ mineIds, moments: [...this.state.moments, m] });
        this.createdListeners.forEach((l) => l(m, 'self'));
      }
      return m;
    } finally {
      this.pendingCreates--;
      if (this.pendingCreates === 0 && this.held.length) {
        const held = this.held;
        this.held = [];
        held.forEach((h) => this.receive(h));
      }
    }
  }

  /** True for stars this device released, including anonymous ones. */
  isMine = (m: Moment) => m.authorId === this.state.user.id || this.state.mineIds.has(m.id);

  async toggleReaction(id: string, kind: ReactionKind): Promise<boolean> {
    const target = this.state.byId.get(id);
    if (!target || !this.backend) return false;
    const mine = this.state.myReactions[id] ?? [];
    const had = mine.includes(kind);
    const delta: 1 | -1 = had ? -1 : 1;
    const nextMine = { ...this.state.myReactions, [id]: had ? mine.filter((k) => k !== kind) : [...mine, kind] };
    const optimistic = { ...target.reactions, [kind]: Math.max(0, target.reactions[kind] + delta) };
    this.set({ myReactions: nextMine, moments: this.state.moments.map((x) => (x.id === id ? { ...x, reactions: optimistic } : x)) });
    writeJSON(REACT_KEY, nextMine);
    try {
      const reactions = await this.backend.react(id, kind, delta);
      if (reactions) this.set({ moments: this.state.moments.map((x) => (x.id === id ? { ...x, reactions } : x)) });
    } catch (err) {
      const reverted = { ...this.state.myReactions, [id]: mine };
      writeJSON(REACT_KEY, reverted);
      this.set({ myReactions: reverted, moments: this.state.moments.map((x) => (x.id === id ? { ...x, reactions: target.reactions } : x)) });
      toast({ tone: 'error', title: 'That reaction drifted off', body: (err as Error).message });
      return false;
    }
    return !had;
  }

  rename(name: string) {
    const user = { ...this.state.user, name: name.trim().slice(0, 32) || this.state.user.name };
    writeJSON(USER_KEY, user);
    this.set({ user });
  }

  markNotificationsRead() {
    if (!this.state.notifications.some((n) => !n.read)) return;
    const notifications = this.state.notifications.map((n) => ({ ...n, read: true }));
    writeJSON(NOTE_KEY, notifications);
    this.set({ notifications });
  }
}

export const skyStore = new SkyStore();

export function useSky<T>(selector: (s: SkyState) => T): T {
  return useSyncExternalStore(skyStore.subscribe, () => selector(skyStore.getState()));
}

// ——— derived helpers

export const moodColor = (m: Moment) => m.color || MOOD_MAP[m.mood].color;

/** All stars in the constellation rooted at `rootId` (root first, then by time). */
export function constellationOf(state: SkyState, rootId: string): Moment[] {
  const root = state.byId.get(rootId);
  if (!root) return [];
  return [root, ...state.moments.filter((m) => m.rootId === rootId)];
}

export function totalReactions(m: Moment) {
  return m.reactions.shine + m.reactions.warmth + m.reactions.metoo + m.reactions.wish;
}
