import { startClusterJob } from '@utils/clusterJob';
import { simulatorRecordingService } from './recordings/simulatorRecording.service';
import { pumpRenders } from './renders/simulatorRender.queue';
import { simulatorScenarioRunner } from './scenarios/simulatorScenario.runner';
import { failStuckLaunches, pumpSessions } from './sessions/simulatorPump';
import { isWorkerConfigured } from './worker/simulatorWorker.client';

const PUMP_MS = 3_000;
const HOUSEKEEPING_MS = 10 * 60_000;

/** What is open right now: browsers, recordings being made, the render that is running. */
export async function simulatorTick(): Promise<void> {
  if (!(await isWorkerConfigured('browser'))) return;
  await pumpSessions();
  await simulatorRecordingService.poll();
}

/** What nobody is watching: launches and runs a restart left behind, files whose time is up. */
export async function simulatorHousekeeping(): Promise<void> {
  await failStuckLaunches();
  await simulatorScenarioRunner.failOrphans();
  await simulatorRecordingService.expire();
}

/** Both no-ops where there is no worker, and everywhere but the scheduler leader. */
export function startSimulator(): () => void {
  const stops = [
    startClusterJob({ component: 'simulator', operation: 'tick', firstDelayMs: 30_000, intervalMs: PUMP_MS, run: simulatorTick }),
    startClusterJob({ component: 'simulator', operation: 'renders', firstDelayMs: 35_000, intervalMs: PUMP_MS, run: pumpRenders }),
    startClusterJob({ component: 'simulator', operation: 'housekeeping', firstDelayMs: 90_000, intervalMs: HOUSEKEEPING_MS, run: simulatorHousekeeping }),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
