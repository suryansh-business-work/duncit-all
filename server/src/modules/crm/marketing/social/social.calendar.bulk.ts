import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { SocialPostModel } from './social.model';
import { SocialScheduledPostModel, type SocialScheduledPostDoc } from './social.publish.model';
import { checkedLabels, labelsOf } from './social.calendar.settings';
import { takeDownPlanned, takeDownPublished } from './social.network.delete';
import { socialPublishService } from './social.publish.service';
import { guardProblems, storedGuardPost } from './social.publishGuard';
import { postTitle } from './social.publisher';
import { forgetQuality } from './social.quality';
import type { CalendarRef } from './social.quality.model';
import type { SocialPlatform } from './social.types';
import { userActor, withRun, type RunContext } from '../runs/marketingRun.service';

/**
 * Several posts of the calendar at once: delete, move in time, take back to
 * drafts, label. Every post is handled on its own and answers for itself, so
 * one that cannot be changed never stops the others.
 */
export const MAX_BULK = 100;
/** A minute of grace, so "now" typed a few seconds late is not refused. */
const PAST_GRACE_MS = 60_000;

export interface BulkItemResult extends CalendarRef {
  ok: boolean;
  /** Why it was left as it was. */
  message: string | null;
}

export interface BulkResult {
  done: number;
  failed: number;
  results: BulkItemResult[];
}

/** Who asked, and whether they may change what is already cleared to go out. */
export interface BulkActor {
  id: string;
  publisher: boolean;
}

export interface RescheduleInput {
  /** Every post goes out at this time. */
  scheduled_at?: string | null;
  /** Or each is moved by this many minutes; back when negative. */
  shift_minutes?: number | null;
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

const keyOf = (ref: CalendarRef) => `${ref.kind} ${ref.id}`;

/** Each post once, and no more than one call takes. */
function checkedRefs(refs: readonly CalendarRef[]): CalendarRef[] {
  const once = [...new Map(refs.map(({ kind, id }) => [keyOf({ kind, id }), { kind, id }])).values()];
  if (once.length === 0) badInput('Pick at least one post.');
  if (once.length > MAX_BULK) badInput(`Pick at most ${MAX_BULK} posts at a time.`);
  return once;
}

/** Run `work` on each post; what it throws is that post's own message. */
async function eachPost(refs: readonly CalendarRef[], work: (ref: CalendarRef) => Promise<void>): Promise<BulkResult> {
  const results = await inSequence(refs, async ({ kind, id }): Promise<BulkItemResult> => {
    try {
      await work({ kind, id });
      return { kind, id, ok: true, message: null };
    } catch (error) {
      if (error instanceof GraphQLError) return { kind, id, ok: false, message: error.message };
      logs.server.error('social-calendar', 'bulk', { error, kind, post_id: id, msg: 'a bulk change failed on one post' });
      return { kind, id, ok: false, message: 'Something went wrong with this post. Try it again.' };
    }
  });
  const done = results.filter((result) => result.ok).length;
  return { done, failed: results.length - done, results };
}

const planned = (ids: readonly string[]): CalendarRef[] => checkedRefs(ids.map((id) => ({ kind: 'PLANNED', id })));

async function loadPlanned(id: string): Promise<SocialScheduledPostDoc> {
  const post = isValidObjectId(id) ? await SocialScheduledPostModel.findById(id).lean<SocialScheduledPostDoc>() : null;
  if (!post) badInput('This post is no longer there.');
  return post;
}

/** Remove a Duncit post; with a run, from the networks it is out on first, and from here only once they all let go. */
async function deletePlanned(id: string, run: RunContext | null): Promise<void> {
  const post = await loadPlanned(id);
  if (post.status === 'PUBLISHING') badInput('This post is going out right now. Wait for it to finish.');
  const refusals = run ? await takeDownPlanned(run, post) : [];
  if (refusals.length > 0) badInput(refusals.join(' '));
  await socialPublishService.remove(id);
}

interface SyncedPost {
  _id: unknown;
  account_id: string;
  platform: SocialPlatform;
  external_id: string;
}

async function deletePublished(id: string, run: RunContext | null): Promise<void> {
  if (!run) badInput('This post lives on its network only. Choose to delete it from the networks too.');
  const post = isValidObjectId(id) ? await SocialPostModel.findById(id).select('account_id platform external_id').lean<SyncedPost>() : null;
  if (!post) badInput('This post is no longer there.');
  const refusals = await takeDownPublished(run, post);
  if (refusals.length > 0) badInput(refusals.join(' '));
  await forgetQuality([{ kind: 'PUBLISHED', id }]);
}

const deleteOne = ({ kind, id }: CalendarRef, run: RunContext | null): Promise<void> => (kind === 'PLANNED' ? deletePlanned(id, run) : deletePublished(id, run));

/** What the run is called in Activity: the post's own words for one, a count for several. */
async function runName(refs: readonly CalendarRef[]): Promise<string> {
  if (refs.length > 1) return `Delete ${refs.length} posts from their networks`;
  const [{ kind, id }] = refs;
  if (!isValidObjectId(id)) return 'Delete a post from its networks';
  const post =
    kind === 'PLANNED'
      ? await SocialScheduledPostModel.findById(id).select('text').lean<{ text?: string | null }>()
      : await SocialPostModel.findById(id).select('text').lean<{ text?: string | null }>();
  return `Delete "${postTitle(post?.text ?? '')}" from its networks`;
}

/** The new time of a post, checked: it must lie ahead. */
function newTime(current: Date | null | undefined, input: RescheduleInput): Date {
  if (input.scheduled_at) {
    const at = new Date(input.scheduled_at);
    if (Number.isNaN(at.getTime())) badInput('That date and time could not be read.');
    return at;
  }
  if (!current) badInput('This draft has no date to move. Give it a date first.');
  return new Date(current.getTime() + (input.shift_minutes ?? 0) * 60_000);
}

const MOVABLE = new Set<string>(['DRAFT', 'PENDING_APPROVAL', 'SCHEDULED']);

async function rescheduleOne(id: string, input: RescheduleInput, actor: BulkActor): Promise<void> {
  const post = await loadPlanned(id);
  if (!MOVABLE.has(post.status)) badInput('Only a draft, a scheduled post or one waiting for approval can be moved.');
  if (post.status === 'SCHEDULED' && !actor.publisher) badInput('Only a manager can move a post that is already cleared to go out.');
  const at = newTime(post.scheduled_at, input);
  if (at.getTime() < Date.now() - PAST_GRACE_MS) badInput('Pick a time in the future for this post.');
  // A draft is never held up; anything meant to go out must still keep the Publishing Guard's limits at its new time.
  if (post.status !== 'DRAFT') {
    const problems = await guardProblems(storedGuardPost(post, at));
    if (problems.length > 0) badInput(problems.join(' '));
  }
  // Filtered by how it stood when it was read: one the publisher has claimed since is left to it.
  const moved = await SocialScheduledPostModel.updateOne({ _id: post._id, status: post.status }, { $set: { scheduled_at: at, updated_by: actor.id } });
  if (moved.matchedCount === 0) badInput('This post changed while it was being moved. Look at it and try again.');
}

async function labelOne(id: string, add: readonly string[], remove: ReadonlySet<string>, actor: BulkActor): Promise<void> {
  const post = await loadPlanned(id);
  const kept = (post.labels ?? []).filter((label) => !remove.has(label.toLowerCase()));
  await SocialScheduledPostModel.updateOne({ _id: post._id }, { $set: { labels: checkedLabels([...kept, ...add]), updated_by: actor.id } });
}

export const socialCalendarBulk = {
  /**
   * Delete posts. Without `fromNetworks` only what is in Duncit goes, and a
   * post already out stays on its network. With it, each post is taken down
   * from its networks first, on a run in Activity; one a network refuses to
   * delete stays, with the reason.
   */
  async remove(refs: readonly CalendarRef[], fromNetworks: boolean, actor: BulkActor): Promise<BulkResult> {
    const posts = checkedRefs(refs);
    if (!fromNetworks) return eachPost(posts, (ref) => deleteOne(ref, null));
    if (!actor.publisher) badInput('Only a manager can delete a post from its networks.');
    const run = { workflow: 'OTHER' as const, name: await runName(posts), trigger: 'USER' as const, actor: await userActor({ id: actor.id }) };
    return withRun(run, (ctx) => eachPost(posts, (ref) => deleteOne(ref, ctx)));
  },

  /** Move posts to one time, or each by as much. Only a manager moves what is already cleared to go out. */
  async reschedule(ids: readonly string[], input: RescheduleInput, actor: BulkActor): Promise<BulkResult> {
    const posts = planned(ids);
    if (!input.scheduled_at && !input.shift_minutes) badInput('Pick a new time, or how far to move the posts.');
    return await eachPost(posts, ({ id }) => rescheduleOne(id, input, actor));
  },

  /** Take waiting posts back: drafts again, with no date and their approval closed. */
  async toDrafts(ids: readonly string[], actor: BulkActor): Promise<BulkResult> {
    return await eachPost(planned(ids), async ({ id }) => {
      const taken = await socialPublishService.withdraw(id, actor.id);
      if (!taken) badInput('This post is not waiting to go out.');
    });
  },

  /** Add labels to posts and take others off. */
  async label(ids: readonly string[], add: readonly string[], remove: readonly string[], actor: BulkActor): Promise<BulkResult> {
    const posts = planned(ids);
    const adding = checkedLabels(add);
    const removing = new Set(labelsOf(remove).map((label) => label.toLowerCase()));
    if (adding.length === 0 && removing.size === 0) badInput('Pick a label to add or to take off.');
    return await eachPost(posts, ({ id }) => labelOne(id, adding, removing, actor));
  },
};
