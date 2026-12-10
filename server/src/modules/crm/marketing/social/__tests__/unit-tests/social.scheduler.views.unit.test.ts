/**
 * The sync clock's first pass fills synced posts' views from the insights
 * already kept, once per process: after it worked once it is not run again,
 * and a failure is logged, never stops the sync and is tried on the next tick.
 */
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));
jest.mock('../../social.comment.automation', () => ({ runCommentAutomation: jest.fn() }));
jest.mock('../../social.sync', () => ({ syncDueAccounts: jest.fn() }));
jest.mock('../../social.publisher', () => ({ publishDue: jest.fn(), recoverStuckPosts: jest.fn() }));
jest.mock('../../social.health', () => ({ runHealthChecks: jest.fn() }));
jest.mock('../../social.tokens', () => ({ sealLegacyTokens: jest.fn() }));
jest.mock('../../social.webhook.queue', () => ({ retryPendingDeliveries: jest.fn(), startWebhookWorker: jest.fn() }));
jest.mock('../../social.postViews', () => ({ backfillPostViews: jest.fn() }));

import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { backfillPostViews } from '../../social.postViews';
import { startSocialAccountsScheduler } from '../../social.scheduler';
import { syncDueAccounts } from '../../social.sync';

/** The sync clock's pass, as the scheduler hands it to the cluster job. */
function syncPass(): () => Promise<void> {
  jest.mocked(startClusterJob).mockClear();
  startSocialAccountsScheduler();
  const job = jest.mocked(startClusterJob).mock.calls.find(([one]) => one.operation === 'sync');
  if (!job) throw new Error('no sync job was started');
  return job[0].run;
}

let info: jest.SpyInstance;
let error: jest.SpyInstance;

beforeEach(() => {
  jest.mocked(backfillPostViews).mockReset();
  jest.mocked(syncDueAccounts).mockReset().mockResolvedValue(undefined);
  info = jest.spyOn(logs.server, 'info').mockImplementation(() => undefined);
  error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('the sync pass and posts’ views', () => {
  it('fills them on its first pass only, and says how many it filled', async () => {
    jest.mocked(backfillPostViews).mockResolvedValue(4);
    const run = syncPass();

    await run();
    await run();

    expect(backfillPostViews).toHaveBeenCalledTimes(1);
    expect(syncDueAccounts).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenCalledWith('social-accounts-scheduler', 'backfillPostViews', expect.objectContaining({ filled: 4 }));
  });

  it('says nothing when there was nothing to fill', async () => {
    jest.mocked(backfillPostViews).mockResolvedValue(0);
    await syncPass()();
    expect(info).not.toHaveBeenCalled();
  });

  it('logs a failure, still syncs, and tries again on the next pass', async () => {
    jest.mocked(backfillPostViews).mockRejectedValueOnce(new Error('mongo away')).mockResolvedValueOnce(0);
    const run = syncPass();

    await run();
    expect(error).toHaveBeenCalledWith('social-accounts-scheduler', 'backfillPostViews', expect.objectContaining({ msg: expect.any(String) }));
    expect(syncDueAccounts).toHaveBeenCalledTimes(1);

    await run();
    expect(backfillPostViews).toHaveBeenCalledTimes(2);
  });
});
