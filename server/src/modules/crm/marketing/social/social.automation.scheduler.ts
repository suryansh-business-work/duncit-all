/**
 * The clocks behind Direct Messages › Automation.
 *
 * - AI-REPLY, every ten seconds: the answers that are due (social.aiReply.ts).
 * - CHAT-CARE, every minute: people's photos and names, chats mapped to leads,
 *   how people feel, follow-ups, hot leads, quiet chats closed. Each part on
 *   its own, so one that fails stops none of the others.
 *
 * Each loop runs one pass at a time, on the scheduler leader. No-ops under
 * NODE_ENV=test.
 */
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { inSequence } from '@utils/in-sequence';
import { runDueReplies, runFollowUps } from './social.aiReply';
import { addHotLeads, closeIdleChats, mapPendingChats } from './social.chat.care';
import { refreshProfiles } from './social.chat.profile';
import { readPendingSentiment } from './social.chat.sentiment';

const COMPONENT = 'social-automation-scheduler';
const REPLY_TICK_MS = 10_000;
const REPLY_FIRST_DELAY_MS = 30_000;
const CARE_TICK_MS = 60_000;
const CARE_FIRST_DELAY_MS = 120_000;

type Part = readonly [name: string, run: () => Promise<number>];

const CARE: readonly Part[] = [
  ['profiles', () => refreshProfiles()],
  ['leads', () => mapPendingChats()],
  ['sentiment', () => readPendingSentiment()],
  ['follow-ups', () => runFollowUps()],
  ['hot-leads', () => addHotLeads()],
  ['close', () => closeIdleChats()],
];

/** Every part in turn; a failed one is logged and the rest still run. */
export async function runChatCare(parts: readonly Part[] = CARE): Promise<void> {
  await inSequence(parts, async ([name, run]) => {
    try {
      await run();
    } catch (error) {
      logs.server.error(COMPONENT, name, { error, msg: `${name} failed` });
    }
  });
}

export function startSocialAutomationScheduler(): () => void {
  const stopReplies = startClusterJob({
    component: COMPONENT,
    operation: 'ai-reply',
    firstDelayMs: REPLY_FIRST_DELAY_MS,
    intervalMs: REPLY_TICK_MS,
    run: () => runDueReplies(),
  });
  const stopCare = startClusterJob({
    component: COMPONENT,
    operation: 'chat-care',
    firstDelayMs: CARE_FIRST_DELAY_MS,
    intervalMs: CARE_TICK_MS,
    run: () => runChatCare(),
  });
  return () => {
    stopReplies();
    stopCare();
  };
}
