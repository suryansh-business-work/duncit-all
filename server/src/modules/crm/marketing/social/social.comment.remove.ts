import { logs } from '@observability/log';
import { userActor, withRun, type RunActor } from '../runs/marketingRun.service';
import { READERS } from './providers';
import { SocialApiError } from './providers/http';
import { REMOVERS } from './providers/removals';
import { accountToActAs, commenter, loadComment, lockComment, missingRemovalPermission, reasonOf, refuse, unlockComment } from './social.comment.access';
import { SocialAccountModel, SocialCommentModel, SocialPostModel } from './social.model';
import { inboxComment } from './social.inbox';
import { freshHandle } from './social.sync';

/**
 * Taking a comment off its post, on the network: by a person from the Inbox or
 * by the comment automation. It cannot be undone, so it is checked like a reply
 * (the account, its permission, its app) and nothing is marked removed until
 * the network said yes. Our copy stays, with who took it down and when: it is
 * the record of what was removed. Every one is a MarketingRun (INBOX_REPLY).
 */
const RUN_NAME = { DELETE: 'Delete the comment by', HIDE: 'Hide the comment by', REJECT: 'Remove the comment by' } as const;

export interface RemovalSender {
  actor: RunActor;
  /** The approval run an approved delete continues. */
  parent_run_id?: string;
}

async function markRemoved(id: string, actor: RunActor, how: string): Promise<void> {
  const now = new Date();
  await SocialCommentModel.updateOne(
    { _id: id },
    {
      $set: {
        removed_at: now,
        removed_how: how,
        removed_by_user_id: actor.id ?? '',
        removed_by_name: actor.name ?? '',
        status: 'DONE',
        review_status: 'REVIEWED',
        reviewed_by: actor.id ?? null,
        reviewed_at: now,
        last_activity_at: now,
      },
    }
  );
}

/** Take the comment down on its network as `sender`; the comment comes back as it now stands. */
export async function removeComment(id: string, sender: RemovalSender) {
  const comment = await loadComment(id);
  if (comment.removed_at) refuse('CONFLICT', 'This comment was already taken down.');
  const { account, creds } = await accountToActAs(comment, missingRemovalPermission, 'Taking a comment down');
  if (!(await lockComment(id))) refuse('CONFLICT', 'Something is already being sent to this comment.');
  const remover = REMOVERS[account.platform];
  try {
    const post = await SocialPostModel.findById(comment.post_id).select('external_id').lean();
    await withRun(
      {
        workflow: 'INBOX_REPLY',
        name: `${RUN_NAME[remover.how]} ${commenter(comment)} on ${account.platform}`,
        actor: sender.actor,
        links: { account_id: String(account._id), post_id: comment.post_id },
        ...(sender.parent_run_id ? { parent_run_id: sender.parent_run_id } : {}),
      },
      (run) =>
        run.step(
          'remove',
          `Take the comment down · ${account.name || account.handle || String(account._id)}`,
          async () => {
            const handle = await freshHandle(account, READERS[account.platform], creds);
            await remover.remove(handle, { comment_id: comment.external_id, post_id: post?.external_id ?? '' }, creds);
          },
          { tool: `${account.platform.toLowerCase()}.comment.${remover.how.toLowerCase()}`, input_summary: (comment.text ?? '').slice(0, 200) }
        )
    );
    await markRemoved(id, sender.actor, remover.how);
  } catch (error) {
    if (error instanceof SocialApiError && error.expired) {
      await SocialAccountModel.updateOne({ _id: account._id }, { $set: { status: 'EXPIRED', last_error: error.message } });
    }
    refuse('REMOVE_FAILED', `The comment was not taken down — ${reasonOf(error)}`);
  } finally {
    await unlockComment(id);
  }
  logs.server.info('social-inbox', 'remove', { comment_id: id, how: remover.how, by: sender.actor.id ?? sender.actor.name });
  return inboxComment(id);
}

/** Take the comment down as the signed-in person. */
export async function deleteComment(id: string, user: { id: string; email?: string | null }) {
  return removeComment(id, { actor: await userActor(user) });
}
