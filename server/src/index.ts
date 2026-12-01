import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { Server } from 'socket.io';
import {
  materialize,
  REACTIONS,
  simulateActivity,
  validateDraft,
  type ClientToServerEvents,
  type Moment,
  type MomentDraft,
  type ReactionKind,
  type ServerToClientEvents,
} from '@starfall/shared';
import { createFileStore, createMongoStore, type MomentStore } from './store';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4000;
const SIMULATE = process.env.SIMULATE !== 'false';

async function openStore(): Promise<MomentStore> {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    try {
      const store = await createMongoStore(uri);
      console.log('Connected to MongoDB');
      return store;
    } catch (err) {
      console.warn('MongoDB unavailable, falling back to file storage:', (err as Error).message);
    }
  }
  return createFileStore(resolve(here, '../data/sky.json'));
}

/** Tiny fixed-window rate limiter so one client cannot flood the sky. */
function rateLimit(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? 'unknown';
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    if (++entry.count > limit) return res.status(429).json({ error: 'The sky needs a moment to breathe. Try again shortly.' });
    next();
  };
}

/** Anonymous stars never reveal who released them. */
const publicView = (m: Moment): Moment => (m.anonymous ? { ...m, authorId: 'anonymous' } : m);

const store = await openStore();
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '8kb' }));

const http = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, { cors: { origin: false } });

const broadcastPresence = () => io.emit('presence', { online: io.engine.clientsCount });
io.on('connection', (socket) => {
  broadcastPresence();
  socket.on('disconnect', broadcastPresence);
});

app.get('/api/health', (_req, res) => res.json({ ok: true, storage: store.kind }));

app.get('/api/moments', async (_req, res, next) => {
  try {
    res.json((await store.list()).map(publicView));
  } catch (err) {
    next(err);
  }
});

const REACTION_IDS = new Set<string>(REACTIONS.map((r) => r.id));

app.post('/api/moments', rateLimit(20, 60_000), async (req, res, next) => {
  try {
    const { draft, user } = (req.body ?? {}) as { draft?: Partial<MomentDraft>; user?: { id?: unknown; name?: unknown } };
    const error = validateDraft(draft ?? {});
    if (error) return res.status(400).json({ error });
    if (!user || typeof user.id !== 'string' || user.id.length > 64 || typeof user.name !== 'string') {
      return res.status(400).json({ error: 'Missing stargazer identity.' });
    }
    const moments = await store.list();
    const moment = materialize(draft as MomentDraft, { id: user.id, name: user.name.slice(0, 32) }, moments);
    await store.insert(moment);
    io.emit('moment:created', publicView(moment));
    // The creator gets the full record so their client can recognise it as theirs.
    res.status(201).json(moment);
  } catch (err) {
    if (err instanceof Error && err.message.includes('drifted')) return res.status(404).json({ error: err.message });
    next(err);
  }
});

app.post('/api/moments/:id/react', rateLimit(120, 60_000), async (req, res, next) => {
  try {
    const { kind, delta } = (req.body ?? {}) as { kind?: string; delta?: number };
    if (!kind || !REACTION_IDS.has(kind) || (delta !== 1 && delta !== -1)) return res.status(400).json({ error: 'Invalid reaction.' });
    const reactions = await store.react(String(req.params.id), kind as ReactionKind, delta);
    if (!reactions) return res.status(404).json({ error: 'That star has drifted away.' });
    io.emit('moment:reacted', { id: String(req.params.id), kind: kind as ReactionKind, reactions });
    res.json(reactions);
  } catch (err) {
    next(err);
  }
});

// Serve the built client in production.
const clientDist = resolve(here, '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/api|\/socket\.io).*/, (_req, res) => res.sendFile(join(clientDist, 'index.html')));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong in the sky.' });
});

// A gentle stream of visitors keeps the demo sky alive.
if (SIMULATE) {
  const tick = async () => {
    try {
      const moments = await store.list();
      const latestHuman = [...moments].reverse().find((m) => !m.authorId.startsWith('seed_') && !m.authorId.startsWith('visitor_'));
      const { draft, user } = simulateActivity(moments, Math.random, latestHuman?.authorId);
      const moment = materialize(draft, user, moments);
      await store.insert(moment);
      io.emit('moment:created', publicView(moment));
    } catch (err) {
      console.warn('Simulation tick failed', err);
    }
    setTimeout(tick, 35_000 + Math.random() * 45_000);
  };
  setTimeout(tick, 30_000);
}

http.listen(PORT, () => console.log(`STARFALL sky listening on http://localhost:${PORT} (storage: ${store.kind})`));
