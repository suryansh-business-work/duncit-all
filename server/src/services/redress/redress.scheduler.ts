import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { storeGrievanceService } from '@modules/commerce/storeLegal/storeGrievance.service';
import { grievanceService } from '@modules/content/grievance/grievance.service';

const INTERVAL_MS = 30 * 60_000;
const FIRST_RUN_DELAY_MS = 3 * 60_000;

/** Both desks' clocks, each on its own queue: one failing never holds up the other. */
export async function runRedressSweep(): Promise<void> {
  for (const [name, desk] of [['grievance', grievanceService], ['store-grievance', storeGrievanceService]] as const) {
    try {
      const result = await desk.sweep();
      if (result.acknowledged + result.due > 0) logs.server.info(name, 'sweep', result);
    } catch (error) {
      logs.server.error(name, 'sweep', { error, msg: 'complaint clock sweep failed' });
    }
  }
}

/** Start the sweep. No-ops under NODE_ENV=test. */
export const startRedressScheduler = (): (() => void) =>
  startClusterJob({
    component: 'grievance',
    operation: 'clock',
    firstDelayMs: FIRST_RUN_DELAY_MS,
    intervalMs: INTERVAL_MS,
    run: runRedressSweep,
  });
