/**
 * The clocks behind Direct Messages › Followers.
 *
 * - SEND, every ten seconds: the due messages of sends to several followers,
 *   at most one an account (follower.bulk.ts).
 * - READ, every half hour: the lists of the accounts not read for the hours
 *   Settings says (follower.read.ts).
 *
 * Each loop runs one pass at a time, on the scheduler leader. No-ops under
 * NODE_ENV=test.
 */
import { startClusterJob } from '@utils/clusterJob';
import { runDueFollowerMessages } from './follower.bulk';
import { readDueAccounts } from './follower.read';

const COMPONENT = 'social-followers-scheduler';
const SEND_TICK_MS = 10_000;
const SEND_FIRST_DELAY_MS = 45_000;
const READ_TICK_MS = 30 * 60_000;
/** After the accounts' own first sync, so the chats it reads are there. */
const READ_FIRST_DELAY_MS = 8 * 60_000;

export function startSocialFollowersScheduler(): () => void {
  const stopSend = startClusterJob({
    component: COMPONENT,
    operation: 'send',
    firstDelayMs: SEND_FIRST_DELAY_MS,
    intervalMs: SEND_TICK_MS,
    run: () => runDueFollowerMessages(),
  });
  const stopRead = startClusterJob({
    component: COMPONENT,
    operation: 'read',
    firstDelayMs: READ_FIRST_DELAY_MS,
    intervalMs: READ_TICK_MS,
    run: () => readDueAccounts(),
  });
  return () => {
    stopSend();
    stopRead();
  };
}
