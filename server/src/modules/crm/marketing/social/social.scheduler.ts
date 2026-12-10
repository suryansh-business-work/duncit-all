/**
 * The clocks behind Marketing → Social Accounts.
 *
 * - SYNC, every fifteen minutes: each account is read at most once every few
 *   hours (SYNC_EVERY_MS), because the networks' read quotas — X's
 *   especially — are what a tighter loop would spend first. "Sync now" on the
 *   page covers the moment someone wants fresher numbers. Its first pass also
 *   seals any token still stored in the clear (social.tokens.ts), so an
 *   upgrade needs no separate migration step.
 * - PUBLISH, every minute: send every scheduled post whose time has come, and
 *   close out any a restart left half-sent.
 * - HEALTH, daily: one profile read per account, and a reminder to the owner
 *   when a token has a week or less to live.
 * - COMMENT-AUTOMATION, every minute: answer, take down or leave the comments
 *   the AI has read, as Comments › Settings says (social.comment.automation.ts).
 * - WEBHOOK-RETRY, every minute: Meta webhook deliveries that were never run,
 *   failed, or were abandoned mid-run (social.webhook.queue.ts). The queue
 *   worker that runs fresh deliveries starts here too.
 *
 * Each loop runs one pass at a time. No-ops under NODE_ENV=test.
 */
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { runCommentAutomation } from './social.comment.automation';
import { syncDueAccounts } from './social.sync';
import { backfillPostViews } from './social.postViews';
import { publishDue, recoverStuckPosts } from './social.publisher';
import { runHealthChecks } from './social.health';
import { sealLegacyTokens } from './social.tokens';
import { retryPendingDeliveries, startWebhookWorker } from './social.webhook.queue';

const SYNC_TICK_MS = 15 * 60_000;
/** Let the server settle after boot before calling out to four networks. */
const SYNC_FIRST_DELAY_MS = 180_000;
const PUBLISH_TICK_MS = 60_000;
const PUBLISH_FIRST_DELAY_MS = 30_000;
const HEALTH_TICK_MS = 24 * 60 * 60_000;
const HEALTH_FIRST_DELAY_MS = 10 * 60_000;
/** How often the comment automation looks for something to do. */
const COMMENT_TICK_MS = 60_000;
const COMMENT_FIRST_DELAY_MS = 90_000;
/** Webhook deliveries a crash or a failure left behind are run again this often. */
const WEBHOOK_RETRY_TICK_MS = 60_000;
const COMPONENT = 'social-accounts-scheduler';

async function publishPass(): Promise<void> {
  await recoverStuckPosts();
  await publishDue();
}

/**
 * Sealing, and filling posts' views from their snapshots, run once per process
 * before the first sync; a failed attempt is retried on the next tick and
 * never blocks the sync.
 */
function syncPassWithSealing(): () => Promise<void> {
  let sealed = false;
  let backfilled = false;
  return async () => {
    if (!sealed) {
      try {
        await sealLegacyTokens();
        sealed = true;
      } catch (error) {
        logs.server.error(COMPONENT, 'sealLegacyTokens', { error, msg: 'sealing stored social tokens failed' });
      }
    }
    if (!backfilled) {
      try {
        const filled = await backfillPostViews();
        backfilled = true;
        if (filled > 0) logs.server.info(COMPONENT, 'backfillPostViews', { filled, msg: 'filled synced posts’ views from their insights' });
      } catch (error) {
        logs.server.error(COMPONENT, 'backfillPostViews', { error, msg: 'filling synced posts’ views failed' });
      }
    }
    await syncDueAccounts();
  };
}

export function startSocialAccountsScheduler(): () => void {
  const stopSync = startClusterJob({
    component: COMPONENT,
    operation: 'sync',
    firstDelayMs: SYNC_FIRST_DELAY_MS,
    intervalMs: SYNC_TICK_MS,
    run: syncPassWithSealing(),
  });
  const stopPublish = startClusterJob({
    component: COMPONENT,
    operation: 'publish',
    firstDelayMs: PUBLISH_FIRST_DELAY_MS,
    intervalMs: PUBLISH_TICK_MS,
    run: publishPass,
  });
  const stopHealth = startClusterJob({
    component: COMPONENT,
    operation: 'health',
    firstDelayMs: HEALTH_FIRST_DELAY_MS,
    intervalMs: HEALTH_TICK_MS,
    run: runHealthChecks,
  });
  const stopComments = startClusterJob({
    component: COMPONENT,
    operation: 'comment-automation',
    firstDelayMs: COMMENT_FIRST_DELAY_MS,
    intervalMs: COMMENT_TICK_MS,
    run: () => runCommentAutomation(),
  });
  startWebhookWorker();
  const stopWebhookRetry = startClusterJob({
    component: COMPONENT,
    operation: 'webhook-retry',
    firstDelayMs: WEBHOOK_RETRY_TICK_MS,
    intervalMs: WEBHOOK_RETRY_TICK_MS,
    run: async () => {
      await retryPendingDeliveries();
    },
  });
  return () => {
    stopSync();
    stopPublish();
    stopHealth();
    stopComments();
    stopWebhookRetry();
  };
}
