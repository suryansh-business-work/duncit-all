import { GraphQLError } from 'graphql';
import mongoose, { type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { financeDb, financeDbConfigured, paymentsDb } from './financeDb.client';

/**
 * While PostgreSQL owns the financial records (`write_switch.owns`), a write to one
 * happens in both databases or in neither. PostgreSQL goes first: it holds the
 * record, its keys and the rules of money, and then promises to keep the
 * transaction (`PREPARE TRANSACTION`). Only then does MongoDB commit, with a note
 * that says so, and PostgreSQL is told to keep what it promised.
 *
 * A promise outlives a crash of either database or of this server. Whoever finds
 * one that was left behind looks for its note in MongoDB: there, it is kept; not
 * there after longer than any MongoDB transaction can last, it is undone.
 */
const PREFIX = 'fin_';
/** How long what is known about the switch is taken for granted. */
const KNOWN_MS = 10_000;
/** The same after PostgreSQL did not answer. */
const AWAY_MS = 1_000;
/** A promise older than this was left behind by whoever made it. */
const LEFT_BEHIND = '2 seconds';
/** No MongoDB transaction is still open after this: the server ends them after one minute, and the driver gives up on a commit after two. */
const NEVER_COMMITTED = '5 minutes';
/** Longer than PostgreSQL could ever be away, for without its note a promise is undone. */
const NOTES_KEPT_S = 90 * 24 * 60 * 60;
/** PostgreSQL's code for a promise that is not there: somebody else has settled it. */
const SETTLED = '42704';

interface Note {
  _id: string;
  at?: Date;
  owns?: boolean;
}
/** What the promises of PostgreSQL go by. It also says whether PostgreSQL owns the records, for a server that starts while it is away. */
const notes = () => mongoose.connection.collection<Note>('finance_commits');
const OWNER = 'owner';

let known: boolean | undefined;
let asking: Promise<boolean> | undefined;
let knownUntil = 0;
/** What MongoDB was last told about the switch. */
let noted: boolean | undefined;

/** Whether PostgreSQL owned the records when somebody last asked. */
export const knownToOwn = (): boolean => known === true;

/** Look at the switch again at once. For tests. */
export function forgetOwner(): void {
  known = undefined;
  asking = undefined;
  knownUntil = 0;
  noted = undefined;
}

async function noteOwner(owns: boolean): Promise<void> {
  const note = await notes().findOne({ _id: OWNER });
  if ((note?.owns ?? false) !== owns) await notes().updateOne({ _id: OWNER }, { $set: { owns } }, { upsert: true });
  noted = owns;
}

/** Remember what the switch says. */
export async function learnOwner(owns: boolean): Promise<void> {
  known = owns;
  knownUntil = Date.now() + KNOWN_MS;
  if (noted !== owns) await noteOwner(owns).catch((error: unknown) => logs.server.warn('financeDb', 'owner', { error, msg: 'MongoDB was not told who owns the financial records' }));
}

/** Whether PostgreSQL owns the records, when it cannot be asked itself. */
export async function ownsWhileAway(): Promise<boolean> {
  known ??= (await notes().findOne({ _id: OWNER }))?.owns === true;
  return known;
}

/** Read from the row as a whole: a server that starts before the column is there reads that PostgreSQL owns nothing. */
export const OWNS = "coalesce((to_jsonb(write_switch) ->> 'owns')::boolean, false)";

async function askWhoOwns(): Promise<boolean> {
  try {
    const { rows } = await paymentsDb().query(`SELECT FROM finance.write_switch WHERE flow = 'records' AND ${OWNS}`);
    await learnOwner(rows.length > 0);
    return rows.length > 0;
  } catch (error) {
    logs.server.warn('financeDb', 'owner', { error, msg: 'PostgreSQL did not say whether it owns the financial records' });
    knownUntil = Date.now() + AWAY_MS;
    return ownsWhileAway();
  }
}

/**
 * Whether PostgreSQL owns the financial records. Only the first to ask waits for the
 * answer: later it is asked for again behind their back, so that no write waits for
 * a PostgreSQL that is away. A transaction reads the switch itself in any case.
 */
export async function ownsNow(): Promise<boolean> {
  if (!financeDbConfigured()) return false;
  if (known !== undefined && Date.now() < knownUntil) return known;
  asking ??= askWhoOwns().finally(() => {
    asking = undefined;
  });
  // With an answer from before, asking again cannot fail: that answer stands when nobody gives a new one.
  return known ?? asking;
}

/** What a person is told when a write cannot happen because PostgreSQL is away. */
export const ownerAway = (): GraphQLError =>
  new GraphQLError('We could not save this right now, so nothing was changed. Please try again in a few minutes.', { extensions: { code: 'FINANCE_DB_AWAY' } });

export const newPromise = (): string => `${PREFIX}${crypto.randomUUID()}`;

/** Say in the MongoDB transaction itself that PostgreSQL must keep this promise. */
export const notePromise = (id: string, session: ClientSession): Promise<unknown> => notes().insertOne({ _id: id, at: new Date() }, { session });

/** End a promise one way or the other. Doing it twice changes nothing. */
export async function settle(id: string, how: 'COMMIT' | 'ROLLBACK'): Promise<void> {
  try {
    await paymentsDb().query(`${how} PREPARED '${id}'`);
  } catch (error) {
    if ((error as { code?: string }).code !== SETTLED) throw error;
  }
}

/** Notes nobody can need any more go by themselves. */
export const keepNotesTidy = (): Promise<unknown> => notes().createIndex({ at: 1 }, { expireAfterSeconds: NOTES_KEPT_S });

let settling: Promise<void> | undefined;

async function settleAll(): Promise<void> {
  const { rows } = await financeDb().query<{ gid: string; old: boolean }>(
    `SELECT gid, prepared < now() - interval '${NEVER_COMMITTED}' AS old FROM pg_prepared_xacts
     WHERE database = current_database() AND starts_with(gid, $1) AND prepared < now() - interval '${LEFT_BEHIND}'`,
    [PREFIX]
  );
  for (const { gid, old } of rows) {
    const kept = await notes().findOne({ _id: gid }, { readConcern: { level: 'majority' }, readPreference: 'primary' });
    if (!kept && !old) continue;
    await settle(gid, kept ? 'COMMIT' : 'ROLLBACK');
    logs.server.warn('financeDb', 'owner', { promise: gid, outcome: kept ? 'kept' : 'undone', msg: 'A promise left behind was settled' });
  }
}

/** Settle the promises somebody left behind. Any server may do it, at any time. */
export async function settleLeftBehind(): Promise<void> {
  if (!financeDbConfigured()) return;
  settling ??= settleAll().finally(() => {
    settling = undefined;
  });
  await settling;
}
