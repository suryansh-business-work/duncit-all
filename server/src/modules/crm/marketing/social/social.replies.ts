import { userActor, withRun, type RunActor } from '../runs/marketingRun.service';
import { READERS } from './providers';
import { SocialApiError } from './providers/http';
import { REPLIERS } from './providers/replies';
import {
  REPLY_LIMIT,
  accountToActAs,
  commenter,
  loadComment,
  lockComment,
  missingReplyPermission,
  reasonOf,
  refuse,
  unlockComment,
  type CommentTarget,
} from './social.comment.access';
import { SocialAccountModel, SocialCommentModel, SocialPostModel } from './social.model';
import { inboxComment } from './social.inbox';
import { freshHandle, type AccountWithTokens } from './social.sync';
import type { SocialAppCredentials, SocialReplier } from './social.types';

export { REPLY_LIMIT, REPLY_PERMISSION, missingReplyPermission, replyCapabilities } from './social.comment.access';

/**
 * Answering a comment from the Inbox, on the network it was left on, by a
 * person or by the comment automation. An account whose token lacks the
 * permission is refused with NOT_CONFIGURED naming it, before anything is sent
 * (social.comment.access.ts). Every reply that is sent is a MarketingRun
 * (workflow INBOX_REPLY), so Activity shows who answered what and what the
 * network said.
 */
interface Prepared {
  comment: CommentTarget;
  account: AccountWithTokens;
  replier: SocialReplier;
  creds: SocialAppCredentials;
}

/** Everything a reply needs, or the reason it cannot be sent — nothing is locked or sent yet. */
async function prepare(id: string, text: string): Promise<Prepared> {
  const comment = await loadComment(id);
  if (comment.removed_at) refuse('BAD_USER_INPUT', 'This comment was taken down, so it cannot be answered.');
  if (!text) refuse('BAD_USER_INPUT', 'Write the reply first.');
  const limit = REPLY_LIMIT[comment.platform];
  if (text.length > limit) refuse('BAD_USER_INPUT', `A reply on ${comment.platform} is at most ${limit} characters.`);
  const { account, creds } = await accountToActAs(comment, missingReplyPermission, 'Replying');
  const replier = REPLIERS[account.platform];
  // The permission check above already refused a network with no replier.
  if (!replier) refuse('NOT_CONFIGURED', `Replying on ${account.platform} is not possible from here.`);
  return { comment, account, replier, creds };
}

/** The reply, kept on the comment whichever way it went; a sent one marks the comment REPLIED. */
async function record(id: string, actor: RunActor, text: string, outcome: { external_id: string; ok: boolean; error: string }) {
  const now = new Date();
  const entry = { at: now, by_user_id: actor.id ?? '', by_name: actor.name ?? '', text, ...outcome };
  const answered = outcome.ok
    ? { status: 'REPLIED', review_status: 'REVIEWED', reviewed_by: actor.id ?? null, reviewed_at: now }
    : {};
  await SocialCommentModel.updateOne({ _id: id }, { $push: { replies: entry }, $set: { ...answered, last_activity_at: now } });
}

async function send(prepared: Prepared, text: string, sender: ReplySender) {
  const { comment, account, replier, creds } = prepared;
  const post = await SocialPostModel.findById(comment.post_id).select('external_id').lean();
  const platform = account.platform.toLowerCase();
  return withRun(
    {
      workflow: 'INBOX_REPLY',
      name: `Reply to ${commenter(comment)} on ${account.platform}`,
      actor: sender.actor,
      links: { account_id: String(account._id), post_id: comment.post_id },
      ...(sender.parent_run_id ? { parent_run_id: sender.parent_run_id } : {}),
    },
    (run) =>
      run.step(
        'reply',
        `Reply on ${account.platform} · ${account.name || account.handle || String(account._id)}`,
        async () => {
          const handle = await freshHandle(account, READERS[account.platform], creds);
          return replier.reply(handle, { comment_id: comment.external_id, post_id: post?.external_id ?? '' }, text, creds);
        },
        { tool: `${platform}.reply`, input_summary: text.slice(0, 200), summarize: (result) => result.external_id }
      )
  );
}

/** Whoever the reply goes out as: a person, or the automation (under the approval run it continues). */
export interface ReplySender {
  actor: RunActor;
  parent_run_id?: string;
}

/** Answer the comment on its network as `sender`; the comment comes back with the reply on its thread. */
export async function sendCommentReply(id: string, rawText: string, sender: ReplySender) {
  const text = rawText.trim();
  const prepared = await prepare(id, text);
  if (!(await lockComment(id))) refuse('CONFLICT', 'A reply to this comment is already being sent.');
  try {
    const result = await send(prepared, text, sender);
    await record(id, sender.actor, text, { external_id: result.external_id, ok: true, error: '' });
  } catch (error) {
    if (error instanceof SocialApiError && error.expired) {
      await SocialAccountModel.updateOne({ _id: prepared.account._id }, { $set: { status: 'EXPIRED', last_error: error.message } });
    }
    await record(id, sender.actor, text, { external_id: '', ok: false, error: reasonOf(error) });
    refuse('REPLY_FAILED', `The reply was not sent — ${reasonOf(error)}`);
  } finally {
    await unlockComment(id);
  }
  return inboxComment(id);
}

/** Answer the comment as the signed-in person. */
export async function replyToComment(id: string, rawText: string, user: { id: string; email?: string | null }) {
  return sendCommentReply(id, rawText, { actor: await userActor(user) });
}
