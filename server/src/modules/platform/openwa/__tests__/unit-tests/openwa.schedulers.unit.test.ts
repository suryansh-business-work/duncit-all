import { startClusterJob } from '@utils/clusterJob';
import { runPruneTick, runWebhookTick, startOpenWaSchedulers } from '../../openwa.schedulers';

jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

/** The OpenWA background jobs on the scheduler leader, and stopping them. */
describe('startOpenWaSchedulers', () => {
  it('keeps the webhook registered every ten minutes and prunes once a day, and stops both', () => {
    const stops = [jest.fn(), jest.fn()];
    const start = startClusterJob as jest.Mock;
    start.mockReturnValueOnce(stops[0]).mockReturnValueOnce(stops[1]);

    const stop = startOpenWaSchedulers();

    expect(start.mock.calls.map(([job]) => [job.component, job.operation, job.firstDelayMs, job.intervalMs, job.run])).toEqual([
      ['platform.openwa', 'webhooks', 90_000, 600_000, runWebhookTick],
      ['platform.openwa', 'prune', 900_000, 86_400_000, runPruneTick],
    ]);
    expect(stops[0]).not.toHaveBeenCalled();

    stop();
    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(stops[1]).toHaveBeenCalledTimes(1);
  });
});
