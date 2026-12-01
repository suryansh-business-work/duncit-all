import type { SocialMediaType, SocialPostType, SocialPublishStatus, SocialTargetStatus } from '../../social/social.types';
import type { CampaignAction, CampaignRow } from '../campaignStore';
import type { PublishedPost, SocialCampaign, SocialCampaignStatus } from './socialCampaign.model';

/**
 * Where a campaign of posts is, read off its posts. They are ordinary posts: the
 * publisher sends them, a reviewer may send one back, and somebody may change one
 * from the calendar, so the campaign follows them and never the other way round.
 */

/** What is needed of one of its posts. */
export interface CampaignPost {
  _id: unknown;
  text?: string;
  media_url?: string;
  media_type?: SocialMediaType | null;
  post_type?: SocialPostType | null;
  status: SocialPublishStatus;
  scheduled_at: Date | null;
  published_at: Date | null;
  review_note?: string;
  targets: {
    account_id: string;
    status: SocialTargetStatus;
    external_id?: string;
    permalink?: string;
    error?: string;
    published_at?: Date | null;
    attempts?: number;
  }[];
}

const isWaiting = (post: CampaignPost): boolean => post.status === 'SCHEDULED' || post.status === 'PENDING_APPROVAL';
export const isOut = (post: CampaignPost): boolean => post.targets.some((target) => target.status === 'PUBLISHED');
const isTried = (post: CampaignPost): boolean => post.targets.some((target) => (target.attempts ?? 0) > 0);
const isDue = (post: CampaignPost, now: Date): boolean => post.status === 'SCHEDULED' && post.scheduled_at !== null && post.scheduled_at <= now;

/** Once nothing is waiting: all of it, some of it, or none. */
function ended(posts: readonly CampaignPost[]): SocialCampaignStatus {
  if (posts.every((post) => post.status === 'PUBLISHED')) return 'SENT';
  return posts.some(isOut) ? 'PARTIAL' : 'FAILED';
}

export function statusOf(current: Pick<SocialCampaign, 'status' | 'published'>, posts: readonly CampaignPost[], now: Date): SocialCampaignStatus {
  if (current.status === 'CANCELLED') return 'CANCELLED';
  // Nothing but drafts, or nothing left: what went out before stays out, and without it there was nothing.
  if (posts.every((post) => post.status === 'DRAFT')) return current.published.length > 0 ? current.status : 'DRAFT';
  if (posts.some((post) => post.status === 'PUBLISHING')) return 'SENDING';
  if (!posts.some(isWaiting)) return ended(posts);
  return posts.some((post) => isOut(post) || isTried(post) || isDue(post, now)) ? 'SENDING' : 'SCHEDULED';
}

const keyOf = ({ post_id, account_id }: Pick<PublishedPost, 'post_id' | 'account_id'>): string => `${post_id}:${account_id}`;

const EXCERPT = 500;

/** Every post that has gone out since it was last looked, once for each account it is out on. */
export function newlyOut(known: readonly PublishedPost[], posts: readonly CampaignPost[], now: Date): PublishedPost[] {
  const before = new Set(known.map(keyOf));
  const out = posts.flatMap((post) =>
    post.targets
      .filter((target) => target.status === 'PUBLISHED')
      .map(
        (target): PublishedPost => ({
          post_id: String(post._id),
          account_id: target.account_id,
          external_id: target.external_id ?? '',
          permalink: target.permalink ?? '',
          text: (post.text ?? '').slice(0, EXCERPT),
          media_url: post.media_url ?? '',
          media_type: post.media_type ?? null,
          post_type: post.post_type ?? 'FEED',
          published_at: target.published_at ?? post.published_at ?? now,
          figures: {},
          gaps: {},
          read_at: null,
          seen_at: null,
          gone_at: null,
          acknowledged_at: null,
          acknowledged_by: null,
        })
      )
  );
  return out.filter((one) => !before.has(keyOf(one))).sort((a, b) => a.published_at.getTime() - b.published_at.getTime());
}

/** Why it did not go out everywhere: the first network's own words, or the reviewer's. */
export function errorOf(posts: readonly CampaignPost[]): string | null {
  const refusal = posts.flatMap((post) => post.targets).find((target) => target.status === 'FAILED' && target.error)?.error;
  if (refusal) return refusal;
  const note = posts.find((post) => post.status === 'DRAFT' && post.review_note)?.review_note;
  return note ? `Sent back by the reviewer: ${note}` : null;
}

export const failedCount = (posts: readonly CampaignPost[]): number => posts.flatMap((post) => post.targets).filter((target) => target.status === 'FAILED').length;

/** Why it has not gone out yet, when that is somebody's to settle. */
export const holdReason = (posts: readonly CampaignPost[]): string => (posts.some((post) => post.status === 'PENDING_APPROVAL') ? 'APPROVAL' : '');

const FINISHED: ReadonlySet<SocialCampaignStatus> = new Set<SocialCampaignStatus>(['SENT', 'PARTIAL', 'FAILED']);

/** When it started going out and when it was done, off what went out. One that was called off keeps the times it had. */
export function timesOf(doc: Pick<SocialCampaign, 'started_at' | 'sent_at'>, status: SocialCampaignStatus, published: readonly PublishedPost[], now: Date) {
  if (status === 'CANCELLED') return { started_at: doc.started_at, sent_at: doc.sent_at };
  const times = published.map((one) => one.published_at.getTime());
  const begun = FINISHED.has(status) || status === 'SENDING';
  const first = times.length > 0 ? new Date(Math.min(...times)) : now;
  const last = times.length > 0 ? new Date(Math.max(...times)) : now;
  return {
    started_at: doc.started_at ?? (begun ? first : null),
    sent_at: FINISHED.has(status) ? (doc.sent_at ?? last) : null,
  };
}

/** What can be done with a campaign of posts as it stands. */
export function socialActions({ state, sent, failed }: Pick<CampaignRow, 'state' | 'sent' | 'failed'>): CampaignAction[] {
  switch (state) {
    case 'DRAFT':
      return ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'];
    case 'SCHEDULED':
      return ['EDIT', 'LAUNCH', 'CANCEL', 'DUPLICATE'];
    case 'SENDING':
      return ['CANCEL', 'DUPLICATE'];
    case 'PARTIAL':
    case 'FAILED':
      return [...(failed > 0 ? (['RETRY'] as const) : []), 'DUPLICATE', ...(sent === 0 ? (['DELETE'] as const) : [])];
    default:
      return ['DUPLICATE', ...(state === 'CANCELLED' && sent === 0 ? (['DELETE'] as const) : [])];
  }
}
