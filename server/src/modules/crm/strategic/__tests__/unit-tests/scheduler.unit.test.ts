jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));
jest.mock('../../strategic.completion', () => ({ syncCompletions: jest.fn() }));
jest.mock('../../strategic.jobs', () => ({ settleJobs: jest.fn() }));
jest.mock('../../strategic.schedule', () => ({ runDueSchedules: jest.fn() }));

import { startClusterJob } from '@utils/clusterJob';
import { syncCompletions } from '../../strategic.completion';
import { settleJobs } from '../../strategic.jobs';
import { runDueSchedules } from '../../strategic.schedule';
import { startStrategicScheduler } from '../../strategic.scheduler';

const started = jest.mocked(startClusterJob);

describe('startStrategicScheduler', () => {
  it('starts both sweeps every minute and stops both again', async () => {
    const stops = [jest.fn(), jest.fn()];
    started.mockReturnValueOnce(stops[0]).mockReturnValueOnce(stops[1]);
    jest.mocked(syncCompletions).mockResolvedValue(4);
    jest.mocked(settleJobs).mockResolvedValue(1);
    jest.mocked(runDueSchedules).mockResolvedValue(2);

    const stop = startStrategicScheduler();

    const jobs = started.mock.calls.map(([options]) => options);
    expect(jobs.map(({ component, operation, intervalMs }) => ({ component, operation, intervalMs }))).toEqual([
      { component: 'strategic', operation: 'onboarding-sync', intervalMs: 60_000 },
      { component: 'strategic', operation: 'schedules', intervalMs: 60_000 },
    ]);
    await expect(jobs[0].run()).resolves.toBe(4);
    expect(settleJobs).not.toHaveBeenCalled();
    // Stranded researches are closed before new ones start, and both are counted.
    await expect(jobs[1].run()).resolves.toBe(3);
    expect(jest.mocked(settleJobs).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(runDueSchedules).mock.invocationCallOrder[0]);

    expect(stops[0]).not.toHaveBeenCalled();
    stop();
    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(stops[1]).toHaveBeenCalledTimes(1);
  });
});
