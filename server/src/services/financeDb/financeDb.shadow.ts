import mongoose from 'mongoose';
import { logs } from '@observability/log';
import { financeDb, financeDbConfigured } from './financeDb.client';
import { accountsToReplay, replayAccount } from './financeDb.replay';

/** One record of an answer, with only what both databases can say about it. Amounts are whole paise. */
export interface Fact {
  id: string;
  [field: string]: string | number | boolean | null;
}

/**
 * A money question the apps ask, and the same question to PostgreSQL. MongoDB's
 * answer is always the one that is sent; PostgreSQL's is only compared with it.
 */
export interface ShadowRead {
  /** The GraphQL query. */
  query: string;
  /** The collection and field that name everybody who has something to ask about. Without it the question is about everyone at once. */
  askedBy?: readonly [collection: string, field: string];
  ask: (userId: string) => Promise<unknown>;
  facts: (answer: never) => Fact[];
  /** Answers with the same fields. `$1` is the user, when the question is about one. */
  sql: string;
}

/** A change reaches the copy within seconds; an answer that differs is asked for again after this long. */
const COPY_LAG_MS = 5_000;
/** Comparisons under way at once. A burst of requests is sampled, never queued up behind the pool. */
const MAX_UNDER_WAY = 20;
/** How many people a daily sweep asks for, per question. */
const SWEEP_PEOPLE = 1_000;
/** After this many people with a different answer the reason is known to be a general one: the sweep moves on. */
const ENOUGH_DIFFERENCES = 20;
/** What one difference may say. */
const MAX_FIELDS = 20;

const plain = (value: unknown): unknown => (value instanceof Date ? value.toISOString() : (value ?? null));

/** The fields in which the two answers differ, as `<record>.<field>`. */
export function differencesOf(expected: readonly Fact[], found: readonly Record<string, unknown>[]): string[] {
  const rows = new Map(found.map((row) => [String(row.id), row]));
  const differs: string[] = [];
  for (const fact of expected) {
    const row = rows.get(fact.id);
    rows.delete(fact.id);
    if (row) differs.push(...Object.keys(fact).filter((field) => plain(row[field]) !== fact[field]).map((field) => `${fact.id}.${field}`));
    else differs.push(`${fact.id} is missing`);
  }
  return [...differs, ...[...rows.keys()].map((id) => `${id} is extra`)];
}

async function askBoth(read: ShadowRead, userId: string, answered?: { answer: unknown }): Promise<string[]> {
  const answer = answered ? answered.answer : await read.ask(userId);
  const { rows } = await financeDb().query<Record<string, unknown>>(read.sql, read.askedBy ? [userId] : []);
  return differencesOf(read.facts(answer as never), rows);
}

/** Compare one answer and keep the outcome. Returns the fields that differ. */
export async function compareAnswer(read: ShadowRead, userId: string, answered?: { answer: unknown }, lagMs = COPY_LAG_MS): Promise<string[]> {
  let differs = await askBoth(read, userId, answered);
  if (differs.length > 0) {
    await new Promise((resolve) => setTimeout(resolve, lagMs));
    differs = await askBoth(read, userId);
  }
  await keepOutcome(read.query, userId, differs);
  return differs;
}

/** Count comparisons and write down the one that differed. `userId` is empty when it is about nobody in particular. */
export async function keepOutcome(query: string, userId: string, differs: readonly string[], compared = 1): Promise<void> {
  const wrong = differs.length > 0;
  await financeDb().query(
    `INSERT INTO finance.shadow_read AS kept (query, compared, differed, last_differed_at) VALUES ($1, $3, $2::boolean::int, CASE WHEN $2::boolean THEN now() END)
     ON CONFLICT (query) DO UPDATE SET compared = kept.compared + EXCLUDED.compared, differed = kept.differed + EXCLUDED.differed,
       last_compared_at = now(), last_differed_at = coalesce(EXCLUDED.last_differed_at, kept.last_differed_at)`,
    [query, wrong, compared]
  );
  if (!wrong) return;
  const fields = differs.slice(0, MAX_FIELDS).join(', ');
  await financeDb().query('INSERT INTO finance.shadow_difference (query, user_id, fields) VALUES ($1, $2, $3)', [query, userId || null, fields]);
  logs.server.warn('financeDb', 'shadowRead', { query, fields, msg: 'PostgreSQL would have answered differently' });
}

let underWay = 0;

/** Compare an answer that was already sent. Whatever happens here, the person who asked never notices. */
async function compareQuietly(read: ShadowRead, userId: string, answer: unknown): Promise<void> {
  if (underWay >= MAX_UNDER_WAY) return;
  underWay += 1;
  try {
    await compareAnswer(read, userId, { answer });
  } catch (error) {
    logs.server.warn('financeDb', 'shadowRead', { query: read.query, error });
  } finally {
    underWay -= 1;
  }
}

type Resolver = (parent: unknown, args: unknown, ctx: { user?: { id?: string } | null }, info: unknown) => unknown;

/** The same resolvers, with every money question about the person who asks also put to PostgreSQL, after the answer is on its way. */
export function withShadowReads<T extends { Query: object }>(resolvers: T, reads: readonly ShadowRead[]): T {
  const Query: Record<string, unknown> = { ...resolvers.Query };
  for (const read of reads) {
    const answerIt = Query[read.query] as Resolver | undefined;
    if (!answerIt || !read.askedBy) continue;
    Query[read.query] = (async (parent, args, ctx, info) => {
      const answer = await answerIt(parent, args, ctx, info);
      const userId = ctx.user?.id;
      // It never fails: what goes wrong is logged inside.
      if (userId && financeDbConfigured()) compareQuietly(read, userId, answer);
      return answer;
    }) satisfies Resolver;
  }
  return { ...resolvers, Query };
}

/** What `finance.shadow_read` calls the movements that were posted again; it counts them, not the people. */
export const REPLAY = 'movements posted again';

async function compareReplay(accountId: string): Promise<string[]> {
  const { posted, differs } = await replayAccount(accountId);
  await keepOutcome(REPLAY, ownerOf(accountId), differs, posted);
  return differs;
}

/** The person of `USER:<id>:WALLET:INR`, or the gift card of `GIFT_CARD:<id>:VALUE:INR`. */
const ownerOf = (accountId: string): string => accountId.split(':')[1];

/** One record that cannot be read must not end the sweep for everybody after it: it is kept as a difference. */
async function notCompared(query: string, userId: string, error: unknown): Promise<string[]> {
  logs.server.error('financeDb', 'shadowRead', { query, error, msg: 'A money question could not be compared' });
  const differs = ['could not be compared'];
  await keepOutcome(query, userId, differs);
  return differs;
}

/** Everybody a question can be about, or a thousand of them by lot. */
async function peopleOf({ askedBy }: ShadowRead): Promise<string[]> {
  if (!askedBy) return [''];
  const [collection, field] = askedBy;
  const people = await mongoose.connection
    .collection(collection)
    .aggregate<{ _id: unknown }>([{ $match: { [field]: { $type: 'objectId' } } }, { $group: { _id: `$${field}` } }, { $sample: { size: SWEEP_PEOPLE } }])
    .toArray();
  return people.map(({ _id }) => String(_id));
}

/**
 * Once a day, ask every question for everybody it can be about, so that rare cases are compared without
 * waiting for someone to look, and post every movement again.
 */
export async function sweepWhatIsDue(reads: readonly ShadowRead[], keepGoing: () => boolean, lagMs = COPY_LAG_MS): Promise<void> {
  const { rows } = await financeDb().query<{ query: string }>(`SELECT query FROM finance.shadow_read WHERE last_sweep_at > now() - interval '1 day'`);
  const fresh = new Set(rows.map(({ query }) => query));
  const sweeps = [
    ...reads.map((read) => ({
      query: read.query,
      about: () => peopleOf(read),
      compare: (userId: string) => compareAnswer(read, userId, undefined, lagMs),
      person: (userId: string) => userId,
    })),
    { query: REPLAY, about: accountsToReplay, compare: compareReplay, person: ownerOf },
  ];
  for (const { query, about, compare, person } of sweeps) {
    if (fresh.has(query)) continue;
    let differed = 0;
    for (const who of await about()) {
      if (!keepGoing()) return;
      const differs = await compare(who).catch((error: unknown) => notCompared(query, person(who), error));
      if (differs.length > 0) differed += 1;
      if (differed >= ENOUGH_DIFFERENCES) break;
    }
    await financeDb().query(
      'INSERT INTO finance.shadow_read (query, last_sweep_at) VALUES ($1, now()) ON CONFLICT (query) DO UPDATE SET last_sweep_at = now()',
      [query]
    );
  }
}
