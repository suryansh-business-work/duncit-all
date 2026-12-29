import { followCollections, startLeaderWork, type Change, type Follower, type OpenedStream } from '@utils/followCollections';
import { financeDb, financeDbConfigured } from './financeDb.client';
import { checkWhatIsDue } from './financeDb.check';
import { copyCollection, copyRecords } from './financeDb.copy';
import { migrateFinanceDb } from './financeDb.migrate';
import { sweepWhatIsDue, type ShadowRead } from './financeDb.shadow';
import { COPY_SOURCES } from './financeDb.sources';

const MAINTAIN_MS = 10_000;
const STREAM_ID = 'mongodb';

/** Ask for these collections to be copied whole; the leader starts within seconds. */
const requestCopy = (collections: readonly string[]) =>
  financeDb().query(
    `INSERT INTO finance.copy_state (collection) SELECT unnest($1::text[])
     ON CONFLICT (collection) DO UPDATE SET needs_copy = true`,
    [collections]
  );

/** Copy the records one batch of changes touched, each once and as it is now. */
export async function applyFinanceChanges(batch: readonly Change[]): Promise<void> {
  const changed = new Map<string, Map<string, unknown>>();
  const refilled = new Set<string>();
  for (const { ns, documentKey } of batch) {
    const collection = ns?.coll ?? '';
    if (documentKey) changed.set(collection, (changed.get(collection) ?? new Map()).set(String(documentKey._id), documentKey._id));
    else if (collection) refilled.add(collection);
    else COPY_SOURCES.forEach((source) => refilled.add(source.collection));
  }
  for (const source of COPY_SOURCES) {
    const ids = changed.get(source.collection);
    if (ids) await copyRecords(source, [...ids.values()]);
  }
  // Dropped, renamed or loaded again whole (a data clone does this): a full copy finds what is gone and what is new.
  if (refilled.size > 0) await requestCopy([...refilled]);
}

const follower: Follower = {
  name: 'financeDb',
  collections: () => COPY_SOURCES.map(({ collection }) => collection),
  readToken: async () =>
    (await financeDb().query<{ resume_token: unknown }>('SELECT resume_token FROM restricted.copy_stream WHERE id = $1', [STREAM_ID])).rows[0]?.resume_token,
  saveToken: (token) =>
    financeDb().query(
      `INSERT INTO restricted.copy_stream (id, resume_token) VALUES ($1, $2)
       ON CONFLICT (id) DO UPDATE SET resume_token = EXCLUDED.resume_token, saved_at = now()`,
      [STREAM_ID, token ? JSON.stringify(token) : null]
    ),
  apply: applyFinanceChanges,
  onFreshStart: () => requestCopy(COPY_SOURCES.map(({ collection }) => collection)),
};

/** Follow every change to the financial records until told to stop. */
export const followFinanceChanges = (keepGoing: () => boolean, onFollowing?: () => void, open?: () => Promise<OpenedStream>): Promise<void> =>
  followCollections(follower, keepGoing, onFollowing, open);

/** Copy whole whatever was never copied, was emptied, or has not been checked against MongoDB for a day. */
export async function copyWhatIsDue(keepGoing: () => boolean): Promise<void> {
  const { rows } = await financeDb().query<{ collection: string }>(
    `SELECT collection FROM finance.copy_state WHERE NOT needs_copy AND last_full_copy_at > now() - interval '1 day'`
  );
  const fresh = new Set(rows.map(({ collection }) => collection));
  for (const source of COPY_SOURCES) {
    if (keepGoing() && !fresh.has(source.collection)) await copyCollection(source, keepGoing);
  }
}

/**
 * Keep the copy of the financial records in PostgreSQL in step with MongoDB, on
 * the scheduler leader, and compare what both would answer to `reads`. A no-op where this stack has no PostgreSQL. Returns a
 * stop function.
 */
export function startFinanceDbCopy(reads: readonly ShadowRead[]): () => void {
  if (process.env.NODE_ENV === 'test' || !financeDbConfigured()) return () => undefined;
  return startLeaderWork({
    name: 'financeDb',
    prepare: () => migrateFinanceDb(),
    follow: followFinanceChanges,
    maintain: async (keepGoing) => {
      await copyWhatIsDue(keepGoing);
      await checkWhatIsDue(keepGoing);
      await sweepWhatIsDue(reads, keepGoing);
    },
    maintainEveryMs: MAINTAIN_MS,
  });
}
