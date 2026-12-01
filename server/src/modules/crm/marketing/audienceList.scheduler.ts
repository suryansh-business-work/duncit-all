/**
 * The clock behind GROWING audience lists.
 *
 * A growing list keeps everybody who ever matched it, so somebody who matches
 * for a day and then stops must be caught on that day — opening the list is not
 * something to rely on. Hourly, because the filters that move fastest are
 * counted in days. No-ops under NODE_ENV=test.
 */
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { audienceListService } from './audienceList.service';

const TICK_MS = 60 * 60_000;
const FIRST_DELAY_MS = 3 * 60_000;

export async function growAudienceLists(): Promise<void> {
  await audienceListService.backfill();
  const lists = await audienceListService.growAll();
  if (lists > 0) logs.server.info('audienceList', 'grow', { lists });
}

export function startAudienceListScheduler(): () => void {
  return startClusterJob({
    component: 'audienceList',
    operation: 'grow',
    firstDelayMs: FIRST_DELAY_MS,
    intervalMs: TICK_MS,
    run: growAudienceLists,
  });
}
