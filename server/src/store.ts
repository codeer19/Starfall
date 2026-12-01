import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { generateSeed, type Moment, type ReactionKind, type Reactions } from '@starfall/shared';

export interface MomentStore {
  readonly kind: 'mongodb' | 'file';
  list(): Promise<Moment[]>;
  insert(m: Moment): Promise<void>;
  react(id: string, kind: ReactionKind, delta: 1 | -1): Promise<Reactions | null>;
}

/** JSON-file persistence for local development and demos without MongoDB. */
export async function createFileStore(path: string): Promise<MomentStore> {
  let moments: Moment[];
  try {
    moments = JSON.parse(await readFile(path, 'utf8')) as Moment[];
  } catch {
    moments = generateSeed();
  }
  let writing: Promise<void> = Promise.resolve();
  const persist = () => {
    writing = writing.then(async () => {
      await mkdir(dirname(path), { recursive: true });
      const tmp = path + '.tmp';
      await writeFile(tmp, JSON.stringify(moments));
      await rename(tmp, path);
    });
    return writing;
  };
  await persist();

  return {
    kind: 'file',
    async list() {
      return moments;
    },
    async insert(m) {
      moments.push(m);
      await persist();
    },
    async react(id, kind, delta) {
      const m = moments.find((x) => x.id === id);
      if (!m) return null;
      m.reactions[kind] = Math.max(0, m.reactions[kind] + delta);
      await persist();
      return m.reactions;
    },
  };
}

export async function createMongoStore(uri: string): Promise<MomentStore> {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 4000 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || 'starfall');
  const col = db.collection<Moment & { _id?: unknown }>('moments');
  await col.createIndex({ id: 1 }, { unique: true });
  await col.createIndex({ createdAt: 1 });
  await col.createIndex({ rootId: 1 });
  if ((await col.estimatedDocumentCount()) === 0) await col.insertMany(generateSeed());

  return {
    kind: 'mongodb',
    async list() {
      return col.find({}, { projection: { _id: 0 } }).sort({ createdAt: 1 }).toArray() as Promise<Moment[]>;
    },
    async insert(m) {
      await col.insertOne({ ...m });
    },
    async react(id, kind, delta) {
      const res = await col.findOneAndUpdate(
        { id },
        { $inc: { [`reactions.${kind}`]: delta } },
        { returnDocument: 'after', projection: { _id: 0 } },
      );
      if (!res) return null;
      if (res.reactions[kind] < 0) {
        await col.updateOne({ id }, { $set: { [`reactions.${kind}`]: 0 } });
        res.reactions[kind] = 0;
      }
      return res.reactions;
    },
  };
}
