import { io, type Socket } from 'socket.io-client';
import {
  generateSeed,
  materialize,
  simulateActivity,
  validateDraft,
  type ClientToServerEvents,
  type Moment,
  type MomentDraft,
  type ReactionKind,
  type Reactions,
  type ServerToClientEvents,
  type User,
} from '@starfall/shared';

export interface BackendEvents {
  onCreated: (m: Moment) => void;
  onReacted: (id: string, reactions: Reactions) => void;
  onPresence: (online: number) => void;
}

export interface Backend {
  readonly mode: 'local' | 'live';
  load(): Promise<Moment[]>;
  create(draft: MomentDraft, user: User): Promise<Moment>;
  react(id: string, kind: ReactionKind, delta: 1 | -1): Promise<Reactions | null>;
  subscribe(events: BackendEvents): () => void;
}

const SKY_KEY = 'starfall:sky:v1';

/**
 * Runs entirely in the browser: seeded sky, localStorage persistence and a
 * gentle simulated stream of visitors so the sky never feels empty.
 */
export function createLocalBackend(getUser: () => User): Backend {
  let moments: Moment[] = [];
  let events: BackendEvents | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    try {
      localStorage.setItem(SKY_KEY, JSON.stringify(moments));
    } catch {
      /* storage full or unavailable: the sky keeps working in memory */
    }
  };

  const visit = () => {
    const { draft, user } = simulateActivity(moments, Math.random, getUser().id);
    try {
      const m = materialize(draft, user, moments);
      moments.push(m);
      save();
      events?.onCreated(m);
    } catch {
      /* parent vanished; skip this visitor */
    }
  };

  const schedule = (delay = 30_000 + Math.random() * 35_000) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      visit();
      schedule();
    }, delay);
  };

  return {
    mode: 'local',
    async load() {
      try {
        const raw = localStorage.getItem(SKY_KEY);
        if (raw) moments = JSON.parse(raw) as Moment[];
      } catch {
        moments = [];
      }
      if (!Array.isArray(moments) || moments.length === 0) {
        moments = generateSeed();
        save();
      }
      return [...moments];
    },
    async create(draft, user) {
      const error = validateDraft(draft);
      if (error) throw new Error(error);
      const m = materialize(draft, user, moments);
      moments.push(m);
      save();
      // Someone out there notices new stars quickly.
      if (!draft.parentId) schedule(16_000 + Math.random() * 10_000);
      return m;
    },
    async react(id, kind, delta) {
      const m = moments.find((x) => x.id === id);
      if (!m) return null;
      m.reactions = { ...m.reactions, [kind]: Math.max(0, m.reactions[kind] + delta) };
      save();
      return m.reactions;
    },
    subscribe(e) {
      events = e;
      e.onPresence(18 + Math.floor(Math.random() * 30));
      schedule(22_000);
      return () => {
        events = null;
        clearTimeout(timer);
      };
    },
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  } catch {
    // fetch only throws when the request never reached a server (e.g. the API process stopped).
    throw new Error('Can’t reach the STARFALL server. Is `npm run dev` still running?');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || 'The sky is unreachable right now.');
  return body as T;
}

/** Talks to the Express + Socket.IO server for a truly shared sky. */
export function createLiveBackend(): Backend {
  let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
  return {
    mode: 'live',
    load: () => request<Moment[]>('/api/moments'),
    create: (draft, user) => request<Moment>('/api/moments', { method: 'POST', body: JSON.stringify({ draft, user }) }),
    react: (id, kind, delta) =>
      request<Reactions>(`/api/moments/${encodeURIComponent(id)}/react`, { method: 'POST', body: JSON.stringify({ kind, delta }) }),
    subscribe(e) {
      socket = io({ transports: ['websocket', 'polling'] });
      socket.on('moment:created', e.onCreated);
      socket.on('moment:reacted', (p) => e.onReacted(p.id, p.reactions));
      socket.on('presence', (p) => e.onPresence(p.online));
      return () => {
        socket?.disconnect();
        socket = null;
      };
    },
  };
}

/** Uses the server when it answers quickly, otherwise falls back to the in-browser sky. */
export async function detectBackend(getUser: () => User): Promise<Backend> {
  if (new URLSearchParams(location.search).has('local')) return createLocalBackend(getUser);
  try {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch('/api/health', { signal: ctrl.signal });
    clearTimeout(timeout);
    if (res.ok && (await res.json()).ok) return createLiveBackend();
  } catch {
    /* no server: stay local */
  }
  return createLocalBackend(getUser);
}
