import { inSequence } from '@utils/in-sequence';
import type { PublishMedia, SocialPlatform, SocialPostType } from '../../social/social.types';
import { SocialScheduledPostModel } from '../../social/social.publish.model';
import { socialPublishService, type ScheduledPostInput } from '../../social/social.publish.service';
import { bad } from '../campaign.input';
import type { GuardPost } from '../../social/social.publishGuard';
import type { WrittenPost } from './social.input';
import { isOut, type CampaignPost } from './social.state';
import type { PlannedPost, SocialCampaignDoc } from './socialCampaign.model';

/**
 * A campaign's posts, written and sent only through the composer's own service:
 * the same checks, the same approval and the same publisher as any other post.
 */

/** One of its posts in full, as it is stored. */
interface StoredPost extends CampaignPost {
  text: string;
  media: PublishMedia[];
  collaborators: string[];
  post_type?: SocialPostType | null;
  captions?: { platform: SocialPlatform; text: string }[] | null;
  first_comment?: string | null;
  reel_project_id: string;
}

async function storedPosts(campaignId: string): Promise<Map<string, StoredPost>> {
  const posts = await SocialScheduledPostModel.find({ campaign_id: campaignId }).sort({ _id: 1 }).lean<StoredPost[]>();
  return new Map(posts.map((post) => [String(post._id), post]));
}

const isGoing = (post: StoredPost): boolean => post.status === 'PUBLISHING' || isOut(post);

/** What a written post says, as a draft of it. */
function draftOf(doc: SocialCampaignDoc, { at, content }: WrittenPost, stored: StoredPost | undefined): ScheduledPostInput {
  return {
    text: content.text ?? '',
    media: content.media ?? [],
    account_ids: doc.account_ids,
    mode: 'DRAFT',
    // On a draft it only shows on the calendar.
    scheduled_at: at?.toISOString() ?? null,
    post_type: content.post_type,
    first_comment: content.first_comment,
    collaborators: content.collaborators,
    idea_id: content.idea_id,
    // The reel a post carries is kept by an edit that does not mention it, as the composer keeps its pod.
    reel_project_id: content.reel_project_id === undefined ? stored?.reel_project_id : content.reel_project_id,
    pod_id: content.pod_id,
    campaign_id: doc.campaign_id,
  };
}

async function writeOne(doc: SocialCampaignDoc, post: WrittenPost, stored: StoredPost | undefined, userId: string): Promise<string> {
  const input = draftOf(doc, post, stored);
  const saved = post.id ? await socialPublishService.update(post.id, input, userId) : await socialPublishService.create(input, userId);
  return saved.id;
}

/** What is being saved must be of this campaign, each once, and none of it out. */
function assertOwn(posts: readonly WrittenPost[], stored: ReadonlyMap<string, StoredPost>): void {
  const ids = posts.flatMap((post) => post.id ?? []);
  if (new Set(ids).size !== ids.length || ids.some((id) => !stored.has(id))) throw bad('One of the posts is not part of this campaign', 'posts');
  if ([...stored.values()].some(isGoing)) throw bad('Some of its posts are already out, so it cannot be changed any more');
}

const removeEach = (ids: readonly string[]) => inSequence(ids, (id) => socialPublishService.remove(id));

/** Save a campaign's posts as drafts, in order; the ones left out are deleted. */
export async function writePosts(doc: SocialCampaignDoc, posts: readonly WrittenPost[], userId: string): Promise<PlannedPost[]> {
  const stored = await storedPosts(doc.campaign_id);
  assertOwn(posts, stored);
  const kept = new Set(posts.map((post) => post.id));
  await removeEach([...stored.keys()].filter((id) => !kept.has(id)));
  return inSequence(posts, async (post) => ({ post_id: await writeOne(doc, post, stored.get(post.id ?? ''), userId), at: post.at }));
}

/** A post ready to go: what is sent, and when. */
export interface Launch {
  post_id: string;
  /** Null goes out now. */
  at: Date | null;
  input: ScheduledPostInput;
}

/** When a post goes out: at its own time, or with the campaign. */
function timeFor(own: Date | null, campaignAt: Date | null, index: number, now: Date): Date | null {
  if (own && own <= now) throw bad(`The time of post ${index + 1} has passed. Pick a later one, or clear it.`, 'posts');
  return own ?? campaignAt;
}

const launchOf = (doc: SocialCampaignDoc, post: StoredPost, at: Date | null, needsApproval: boolean): Launch => ({
  post_id: String(post._id),
  at,
  input: {
    text: post.text,
    media: post.media,
    account_ids: doc.account_ids,
    mode: at ? 'SCHEDULE' : 'NOW',
    scheduled_at: at?.toISOString() ?? null,
    post_type: post.post_type,
    captions: post.captions,
    first_comment: post.first_comment,
    collaborators: post.collaborators,
    reel_project_id: post.reel_project_id,
    needs_approval: needsApproval,
    campaign_id: doc.campaign_id,
  },
});

/** Its posts in order, each with when it goes out. One put in the queue from the calendar is already on its way, and is left to it. */
export async function launchesOf(doc: SocialCampaignDoc, campaignAt: Date | null, needsApproval: boolean, now: Date): Promise<Launch[]> {
  const stored = await storedPosts(doc.campaign_id);
  if ([...stored.values()].some(isGoing)) throw bad('Some of its posts are already out');
  const planned = doc.plan.flatMap(({ post_id, at }) => {
    const post = stored.get(post_id);
    return post ? [{ post, at }] : [];
  });
  const inPlan = new Set(doc.plan.map((one) => one.post_id));
  const loose = [...stored.values()].filter((post) => !inPlan.has(String(post._id)) && post.status === 'DRAFT').map((post) => ({ post, at: post.scheduled_at }));
  return [...planned, ...loose].map(({ post, at }, index) => launchOf(doc, post, timeFor(at, campaignAt, index, now), needsApproval));
}

/**
 * Everything wrong with any of them is found before the first goes out —
 * including the Publishing Guard's limits between them, so a launch is
 * refused whole rather than stopped half-way.
 */
export async function checkLaunches(launches: readonly Launch[], userId: string): Promise<void> {
  const before: GuardPost[] = [];
  await inSequence(launches, async (launch) => {
    before.push(...(await socialPublishService.check(launch.input, userId, { id: launch.post_id, before })));
  });
}

export async function sendLaunches(launches: readonly Launch[], userId: string): Promise<void> {
  await inSequence(launches, (launch) => socialPublishService.update(launch.post_id, launch.input, userId));
}

/** Take back every post that has not gone out. */
export async function withdrawPosts(campaignId: string, userId: string): Promise<void> {
  await inSequence([...(await storedPosts(campaignId)).keys()], (id) => socialPublishService.withdraw(id, userId));
}

const RETRYABLE: ReadonlySet<string> = new Set(['FAILED', 'PARTIAL']);

/** Send what failed again. Answers how many posts are tried. */
export async function retryPosts(campaignId: string, userId: string): Promise<number> {
  const failed = [...(await storedPosts(campaignId))].filter(([, post]) => RETRYABLE.has(post.status));
  await inSequence(failed, ([id]) => socialPublishService.retry(id, userId));
  return failed.length;
}

export async function removePosts(campaignId: string): Promise<void> {
  await removeEach([...(await storedPosts(campaignId)).keys()]);
}
