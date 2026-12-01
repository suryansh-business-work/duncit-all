import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { SocialAccountModel, SocialPostModel } from './social.model';
import { SocialScheduledPostModel } from './social.publish.model';
import { READERS } from './providers';
import { SocialApiError } from './providers/http';
import { POST_DELETERS, isAlreadyGone, mayDelete } from './providers/post.delete';
import { socialCredentials } from './social.credentials';
import { freshHandle, type AccountWithTokens } from './social.sync';
import type { SocialPlatform, SocialTargetStatus } from './social.types';
import type { RunContext } from '../runs/marketingRun.service';

/**
 * Taking posts down from the networks, one step of a run per network, so
 * Activity shows what was deleted, by whom, and what each network answered.
 * What a network refuses stays as it was, here and there.
 */

/** A post as one network holds it. */
interface LivePost {
  account_id: string;
  platform: SocialPlatform;
  external_id: string;
}

const refuse = (message: string): never => {
  throw new Error(message);
};

/** The account, opened to delete from; throws what stops it. */
async function openToDelete(live: LivePost) {
  const doc = await SocialAccountModel.findById(live.account_id).select('+access_token +refresh_token').lean<AccountWithTokens>();
  if (!doc) return refuse('The account is no longer connected. Delete the post on the network itself.');
  if (doc.status === 'EXPIRED') return refuse('Reconnect the account first.');
  if (!mayDelete(doc.platform, doc.scopes ?? [])) {
    return refuse(`The connection may not delete posts (${POST_DELETERS[doc.platform].scope}). Delete the post on the network itself.`);
  }
  const creds = await socialCredentials(doc.provider, doc.env_entry_id);
  if (!creds) return refuse('This network’s app is not set up yet. Add it under Marketing › Settings › Integrations.');
  return { doc, creds, handle: await freshHandle(doc, READERS[doc.platform], creds) };
}

async function takeDown(live: LivePost): Promise<string> {
  const { doc, creds, handle } = await openToDelete(live);
  try {
    await POST_DELETERS[doc.platform].remove(handle, live.external_id, creds);
    return 'deleted';
  } catch (error) {
    if (isAlreadyGone(error)) return 'was already gone';
    if (error instanceof SocialApiError && error.expired) {
      await SocialAccountModel.updateOne({ _id: doc._id }, { $set: { status: 'EXPIRED', last_error: error.message } });
    }
    throw error;
  }
}

/** One network, as one recorded step; null once it is gone there, else why it is not. */
async function takeDownAsStep(run: RunContext, live: LivePost): Promise<string | null> {
  const platform = live.platform.toLowerCase();
  try {
    await run.step(`${platform}:${live.external_id}`, `Delete from ${live.platform}`, () => takeDown(live), {
      tool: `${platform}.delete`,
      input_summary: live.external_id,
      summarize: (outcome) => outcome,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    logs.server.warn('social-network-delete', 'takeDown', { error, account_id: live.account_id, external_id: live.external_id, msg: 'a network refused to delete a post' });
    return `${live.platform}: ${reason}`;
  }
  // The copy the sync read back goes too; left here it would show a post nobody can open.
  await SocialPostModel.deleteOne({ account_id: live.account_id, external_id: live.external_id });
  return null;
}

interface PublishedTarget extends LivePost {
  status: SocialTargetStatus;
}

/**
 * Take a Duncit post down from every network it is out on. What came down is
 * no longer among its networks; the reasons of those that refused come back.
 */
export async function takeDownPlanned(run: RunContext, post: { _id: unknown; targets: readonly PublishedTarget[] }): Promise<string[]> {
  const live = post.targets.filter((target) => target.status === 'PUBLISHED' && target.external_id);
  const refusals = await inSequence(live, async (target) => {
    const reason = await takeDownAsStep(run, target);
    if (reason === null) await SocialScheduledPostModel.updateOne({ _id: post._id }, { $pull: { targets: { account_id: target.account_id } } });
    return reason;
  });
  return refusals.filter((reason): reason is string => reason !== null);
}

/** Take a post read back from a network down from it. */
export async function takeDownPublished(run: RunContext, post: LivePost): Promise<string[]> {
  const reason = await takeDownAsStep(run, { account_id: post.account_id, platform: post.platform, external_id: post.external_id });
  return reason === null ? [] : [reason];
}
