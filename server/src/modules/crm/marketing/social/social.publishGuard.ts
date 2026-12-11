import { isValidObjectId } from 'mongoose';
import { POD_VISIBLE_FILTER } from '@utils/hidden';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podRowStatusFilter } from '@modules/pods/pod/pod.rowStatus';
import { SocialAccountModel, SocialPostModel } from './social.model';
import { SocialScheduledPostModel } from './social.publish.model';
import { loadPublishGuard, type PublishGuardSettings } from './social.publishGuard.model';
import { captionSimilarity, mediaFingerprint } from './social.publishGuard.text';
import type { SocialPostType } from './social.types';

/**
 * The Publishing Guard's rules. Every way a post gets scheduled or sent —
 * the composer, MCP, campaigns, Pod promotion, agents, the calendar's move —
 * asks here first, so no caller can skip them. A draft is never asked: it is
 * allowed to be wrong until it is meant to go out.
 *
 * Each problem is a whole sentence naming the account and the time, so the
 * person (or the AI) can fix it without guessing. Media and text are only
 * compared between posts of one type: a Story of the picture a feed post
 * carries is how a post is shared, not a copy of it.
 */
export interface GuardPost {
  /** The post itself when it is being changed; it is never compared with itself. */
  id?: string;
  text: string;
  media: readonly { url: string }[];
  post_type: SocialPostType;
  account_ids: readonly string[];
  /** When it goes out. */
  at: Date;
  /** Sent the moment it is saved ("post now"), not at a time. */
  now: boolean;
  pod_id?: string;
}

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** More neighbours than this in a window is already far past any daily limit. */
const NEIGHBOUR_LIMIT = 1000;
/** A post with one of these statuses is out, or on its way. */
const LIVE = ['PENDING_APPROVAL', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'PARTIAL'];

/** One post going to one account, as the rules see it. */
interface Neighbour {
  account_id: string;
  at: Date;
  text: string;
  fingerprint: string;
  /** Null for a post read from the network, which has no type here: it stands for any feed post or Reel. */
  post_type: SocialPostType | null;
  /** Read from the network: only its text is compared. */
  synced: boolean;
}

const sameKind = (type: SocialPostType, neighbour: Neighbour) => (neighbour.post_type === null ? type !== 'STORY' : neighbour.post_type === type);

export const when = (at: Date) => `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export const stoppedProblem = (reason: string) => `Publishing is stopped: ${reason}. A manager can turn it back on in Social Accounts › Guard.`;

async function podProblem(podId: string | undefined, at: Date): Promise<string | null> {
  if (!podId || !isValidObjectId(podId)) return null;
  const pod = await PodModel.findOne({ _id: podId, ...podRowStatusFilter('ACTIVE'), ...POD_VISIBLE_FILTER })
    .select('pod_date_time')
    .lean<{ pod_date_time?: Date | null }>();
  if (!pod) return 'The pod this post promotes is not live: it is cancelled, finished, hidden or not published.';
  if (!pod.pod_date_time || pod.pod_date_time.getTime() <= at.getTime()) return 'The pod this post promotes starts before the post would go out.';
  return null;
}

/** A post as it is stored, with the parts the guard reads; a post stored before carousels, types or pods lacks them. */
export interface StoredPost {
  _id?: unknown;
  text?: string | null;
  post_type?: SocialPostType | null;
  media?: readonly { url: string }[] | null;
  media_url?: string | null;
  pod_id?: string | null;
  targets: readonly { account_id: string; status: string; published_at?: Date | null }[];
}

/** Its media: the list, or the one piece a post stored before carousels kept. */
const storedMedia = (doc: StoredPost) => (doc.media?.length ? doc.media : [{ url: doc.media_url ?? '' }]);

/** A stored post going out at `at`, as the guard sees it — for a post moved on the calendar. */
export const storedGuardPost = (doc: StoredPost, at: Date): GuardPost => ({
  id: String(doc._id),
  text: doc.text ?? '',
  media: storedMedia(doc),
  post_type: doc.post_type ?? 'FEED',
  account_ids: doc.targets.map((target) => target.account_id),
  at,
  now: false,
  pod_id: doc.pod_id ?? '',
});

/**
 * The posts written here that go to these accounts around that time, one
 * entry per account. Every post past a draft has a time it goes out at;
 * a network it went out on keeps the moment it did.
 */
async function plannedNeighbours(post: GuardPost, span: number): Promise<Neighbour[]> {
  const docs = await SocialScheduledPostModel.find({
    ...(post.id && isValidObjectId(post.id) ? { _id: { $ne: post.id } } : {}),
    status: { $in: LIVE },
    'targets.account_id': { $in: post.account_ids },
    scheduled_at: { $gte: new Date(post.at.getTime() - span), $lte: new Date(post.at.getTime() + span) },
  })
    .select('text media media_url post_type targets scheduled_at')
    .limit(NEIGHBOUR_LIMIT)
    .lean<(StoredPost & { scheduled_at: Date })[]>();
  const wanted = new Set(post.account_ids);
  return docs.flatMap((doc) => {
    const fingerprint = mediaFingerprint(storedMedia(doc));
    return doc.targets
      .filter((target) => wanted.has(target.account_id) && target.status !== 'FAILED')
      .map((target) => ({
        account_id: target.account_id,
        at: target.published_at ?? doc.scheduled_at,
        text: doc.text ?? '',
        fingerprint,
        post_type: doc.post_type ?? 'FEED',
        synced: false,
      }));
  });
}

/** Posts read back from the networks, for their text only: a post made in the app is still a post. */
async function syncedNeighbours(post: GuardPost, span: number): Promise<Neighbour[]> {
  const range = { $gte: new Date(post.at.getTime() - span), $lte: new Date(post.at.getTime() + span) };
  const docs = await SocialPostModel.find({ account_id: { $in: post.account_ids }, published_at: range })
    .select('account_id text published_at')
    .limit(NEIGHBOUR_LIMIT)
    .lean<{ account_id: string; text?: string | null; published_at: Date }[]>();
  return docs.map((doc) => ({ account_id: doc.account_id, at: doc.published_at, text: doc.text ?? '', fingerprint: '', post_type: null, synced: true }));
}

/** Posts of the same batch checked before this one (a campaign's launch), as if they were already queued. */
const siblingNeighbours = (siblings: readonly GuardPost[], accounts: ReadonlySet<string>): Neighbour[] =>
  siblings.flatMap((sibling) =>
    sibling.account_ids
      .filter((id) => accounts.has(id))
      .map((account_id) => ({ account_id, at: sibling.at, text: sibling.text, fingerprint: mediaFingerprint(sibling.media), post_type: sibling.post_type, synced: false }))
  );

function dailyProblem(name: string, post: GuardPost, near: readonly Neighbour[], limit: number): string | null {
  const at = post.at.getTime();
  const queued = near.filter((n) => !n.synced).map((n) => n.at.getTime());
  const before = queued.filter((t) => t > at - DAY_MS && t <= at).length;
  const after = queued.filter((t) => t >= at && t < at + DAY_MS).length;
  const most = Math.max(before, after);
  if (most < limit) return null;
  return `${name} already has ${most} posts in the 24 hours around ${when(post.at)}; the limit is ${limit} a day.`;
}

function intervalProblem(name: string, post: GuardPost, near: readonly Neighbour[], minutes: number): string | null {
  if (minutes === 0) return null;
  const clash = near.find((n) => !n.synced && Math.abs(n.at.getTime() - post.at.getTime()) < minutes * MINUTE_MS);
  return clash ? `${name} already has a post at ${when(clash.at)}; keep ${minutes} minutes between two posts.` : null;
}

function duplicateProblems(name: string, post: GuardPost, near: readonly Neighbour[], guard: PublishGuardSettings): string[] {
  if (guard.duplicate_window_days === 0) return [];
  const span = guard.duplicate_window_days * DAY_MS;
  const inWindow = near.filter((n) => sameKind(post.post_type, n) && Math.abs(n.at.getTime() - post.at.getTime()) <= span);
  const fingerprint = mediaFingerprint(post.media);
  const sameMedia = fingerprint ? inWindow.find((n) => n.fingerprint === fingerprint) : undefined;
  const alike = inWindow.find((n) => captionSimilarity(post.text, n.text) * 100 >= guard.caption_similarity);
  return [
    ...(sameMedia ? [`${name} already gets the same picture or video on ${when(sameMedia.at)}.`] : []),
    ...(alike ? [`${name} already gets almost the same text on ${when(alike.at)}.`] : []),
  ];
}

async function accountNames(ids: readonly string[]): Promise<Map<string, string>> {
  const docs = await SocialAccountModel.find({ _id: { $in: ids.filter((id) => isValidObjectId(id)) } })
    .select('name handle')
    .lean<{ _id: unknown; name?: string; handle?: string }[]>();
  return new Map(docs.map((doc) => [String(doc._id), doc.name || doc.handle || 'This account']));
}

/**
 * Everything that keeps this post from going out, in the order a person
 * would fix it; empty when it may go. `siblings` are posts of the same batch
 * checked before it, so a batch is refused whole rather than half-sent.
 */
export async function guardProblems(post: GuardPost, siblings: readonly GuardPost[] = []): Promise<string[]> {
  const guard = await loadPublishGuard();
  const problems: string[] = [];
  if (guard.stopped && post.now) problems.push(stoppedProblem(guard.stop_reason));
  const pod = await podProblem(post.pod_id, post.at);
  if (pod) problems.push(pod);
  const span = Math.max(guard.duplicate_window_days * DAY_MS, DAY_MS);
  const accounts = new Set(post.account_ids);
  const [planned, synced, names] = await Promise.all([plannedNeighbours(post, span), syncedNeighbours(post, span), accountNames(post.account_ids)]);
  const all = [...planned, ...synced, ...siblingNeighbours(siblings, accounts)];
  for (const accountId of accounts) {
    const name = names.get(accountId) ?? 'This account';
    const near = all.filter((n) => n.account_id === accountId);
    const found = [
      dailyProblem(name, post, near, guard.daily_limit),
      intervalProblem(name, post, near, guard.min_interval_minutes),
      ...duplicateProblems(name, post, near, guard),
    ];
    problems.push(...found.filter((problem): problem is string => problem !== null));
  }
  return problems;
}
