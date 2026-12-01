import type { AnyBulkWriteOperation, Types } from 'mongoose';
import { inSequence } from '@utils/in-sequence';
import type { SocialPlatform } from '../social.types';
import { SocialFollowerModel, type SocialFollowerDoc } from './follower.model';
import { usernameKey, type FollowerSource, type FoundFollower } from './follower.types';

/**
 * Found followers kept: one row a person an account, whichever way they were
 * found. A row is the person's when it has their id, or has no id and their
 * username; a username that moved to somebody else is taken off the old row.
 * Nothing known is replaced by an empty answer. One account's lists are stored
 * one at a time (the read's lock, follower.read.ts).
 */
export interface FollowerAccountRef {
  id: string;
  platform: SocialPlatform;
}

export interface StoredFollowers {
  /** New on the list. */
  added: number;
  /** On it again after being gone from it. */
  returned: number;
}

type Known = Pick<SocialFollowerDoc, '_id' | 'external_id' | 'username_key' | 'state' | 'do_not_message'>;

const CHUNK = 500;

/** Each person once, by id or by username; a line that names nobody is dropped. */
export function oncePerPerson(found: readonly FoundFollower[]): FoundFollower[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  return found.filter((person) => {
    const name = usernameKey(person.username);
    const seen = ids.has(person.external_id) || names.has(name);
    if (person.external_id) ids.add(person.external_id);
    if (name) names.add(name);
    return !seen && Boolean(person.external_id || name);
  });
}

function knownRows(accountId: string, people: readonly FoundFollower[]): Promise<Known[]> {
  const ids = people.map((person) => person.external_id).filter(Boolean);
  const names = people.map((person) => usernameKey(person.username)).filter(Boolean);
  return SocialFollowerModel.find({ account_id: accountId, $or: [{ external_id: { $in: ids } }, { username_key: { $in: names } }] })
    .select('_id external_id username_key state do_not_message')
    .lean<Known[]>()
    .exec();
}

interface Match {
  person: FoundFollower;
  key: string;
  /** The row the person already has. */
  row: Known | null;
  /** A second row of theirs, under their username alone: a file named them before the network gave their id. */
  double: Known | null;
  /** A row of somebody else who had this username before. */
  stale: Known | null;
}

/** Whether a row of the same username can be this person: it has no other id of its own. */
const samePerson = (row: Known, person: FoundFollower): boolean => !row.external_id || !person.external_id || row.external_id === person.external_id;

function matchOne(person: FoundFollower, byId: ReadonlyMap<string, Known>, byName: ReadonlyMap<string, Known>): Match {
  const key = usernameKey(person.username);
  const named = byName.get(key);
  const row = byId.get(person.external_id) ?? (named && samePerson(named, person) ? named : undefined) ?? null;
  const other = named && named !== row ? named : null;
  return { person, key, row, double: other && !other.external_id ? other : null, stale: other?.external_id ? other : null };
}

function match(people: readonly FoundFollower[], rows: readonly Known[]): Match[] {
  const byId = new Map(rows.filter((row) => row.external_id).map((row) => [row.external_id, row]));
  const byName = new Map(rows.filter((row) => row.username_key).map((row) => [row.username_key, row]));
  return people.map((person) => matchOne(person, byId, byName));
}

/** What a find says of a person; what it does not say stays as it was. */
function saidOf({ person, key, double }: Match): Record<string, unknown> {
  const words = { external_id: person.external_id, username: person.username, username_key: key, name: person.name, avatar_url: person.avatar_url };
  const facts = { followers_count: person.followers_count, receives_dm: person.receives_dm, followed_at: person.followed_at };
  return {
    ...Object.fromEntries(Object.entries(words).filter(([, value]) => value !== '')),
    ...Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== null)),
    ...(person.verified ? { verified: true } : {}),
    // Two rows becoming one never lose somebody's "Do not message".
    ...(double?.do_not_message ? { do_not_message: true } : {}),
  };
}

function upsertOf(found: Match, account: FollowerAccountRef, source: FollowerSource, at: Date): AnyBulkWriteOperation {
  const said = saidOf(found);
  const seen = { state: 'FOLLOWING', last_seen_at: at, left_at: null, ...(source === 'CHAT' ? { checked_at: at } : {}) };
  if (!found.row) {
    return { insertOne: { document: { account_id: account.id, platform: account.platform, ...said, ...seen, sources: [source], first_seen_at: at } } };
  }
  return { updateOne: { filter: { _id: found.row._id }, update: { $set: { ...said, ...seen }, $addToSet: { sources: source } } } };
}

const idsOf = (rows: readonly (Known | null)[]): Types.ObjectId[] => rows.flatMap((row) => (row ? [row._id] : []));

/** Before the rows are written: doubles go, and a username that is somebody else's now comes off the row that had it. */
async function makeWay(matches: readonly Match[]): Promise<void> {
  const doubles = idsOf(matches.map(({ double }) => double));
  const stale = idsOf(matches.map((one) => one.stale));
  if (doubles.length > 0) await SocialFollowerModel.deleteMany({ _id: { $in: doubles } });
  if (stale.length > 0) await SocialFollowerModel.updateMany({ _id: { $in: stale } }, { $set: { username_key: '' } });
}

async function storeChunk(account: FollowerAccountRef, people: readonly FoundFollower[], source: FollowerSource, at: Date): Promise<StoredFollowers> {
  const matches = match(people, await knownRows(account.id, people));
  await makeWay(matches);
  await SocialFollowerModel.bulkWrite(matches.map((one) => upsertOf(one, account, source, at)));
  return {
    // Somebody who wrote to us and did not follow was never on the list, so following now is new.
    added: matches.filter(({ row }) => !row || row.state === 'NOT_FOLLOWING').length,
    returned: matches.filter(({ row }) => row?.state === 'LEFT').length,
  };
}

export async function storeFollowers(account: FollowerAccountRef, found: readonly FoundFollower[], source: FollowerSource, at: Date): Promise<StoredFollowers> {
  const people = oncePerPerson(found);
  const chunks = Array.from({ length: Math.ceil(people.length / CHUNK) }, (_, index) => people.slice(index * CHUNK, (index + 1) * CHUNK));
  const stored = await inSequence(chunks, (chunk) => storeChunk(account, chunk, source, at));
  return stored.reduce((sum, one) => ({ added: sum.added + one.added, returned: sum.returned + one.returned }), { added: 0, returned: 0 });
}

/** Everybody a whole list read at `at` no longer has. Resolves to how many left. */
export async function markLeft(accountId: string, at: Date): Promise<number> {
  const gone = await SocialFollowerModel.updateMany(
    { account_id: accountId, state: 'FOLLOWING', last_seen_at: { $lt: at } },
    { $set: { state: 'LEFT', left_at: at } }
  );
  return gone.modifiedCount;
}

/** Somebody who wrote to us and does not follow. Resolves to whether they did before. */
export async function storeNotFollowing(account: FollowerAccountRef, person: FoundFollower, at: Date): Promise<boolean> {
  const [found] = match([person], await knownRows(account.id, [person]));
  await makeWay([found]);
  const said = saidOf(found);
  const wasFollowing = found.row?.state === 'FOLLOWING' || found.double?.state === 'FOLLOWING';
  if (found.row) {
    await SocialFollowerModel.updateOne({ _id: found.row._id }, { $set: { ...said, checked_at: at, ...(wasFollowing ? { state: 'LEFT', left_at: at } : {}) } });
    return wasFollowing;
  }
  await SocialFollowerModel.create({
    account_id: account.id,
    platform: account.platform,
    ...said,
    state: 'NOT_FOLLOWING',
    sources: ['CHAT'],
    first_seen_at: at,
    last_seen_at: at,
    checked_at: at,
  });
  return false;
}
