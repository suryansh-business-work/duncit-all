import { startClusterJob } from '@utils/clusterJob';
import { syncCompletions } from './strategic.completion';
import { settleJobs } from './strategic.jobs';
import { runDueSchedules } from './strategic.schedule';

/** Every minute: link finished onboardings to the CRM, close stranded researches, start the ones that are due. */
export function startStrategicScheduler(): () => void {
  const stops = [
    startClusterJob({ component: 'strategic', operation: 'onboarding-sync', firstDelayMs: 90_000, intervalMs: 60_000, run: () => syncCompletions() }),
    startClusterJob({ component: 'strategic', operation: 'schedules', firstDelayMs: 120_000, intervalMs: 60_000, run: async () => (await settleJobs()) + (await runDueSchedules()) }),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}
