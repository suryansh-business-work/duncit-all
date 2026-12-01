const jobs: { component: string; operation: string; intervalMs: number; run: () => Promise<unknown> }[] = [];
const stop = jest.fn();
jest.mock('@utils/clusterJob', () => ({
  startClusterJob: (job: (typeof jobs)[number]) => {
    jobs.push(job);
    return stop;
  },
}));
jest.mock('../../app.engine', () => ({ ...jest.requireActual('../../app.engine'), runAppEngine: jest.fn(async () => undefined) }));

import { APP_TICK_MS, startCampaignJobs } from '../../../campaignTick';
import { runAppEngine } from '../../app.engine';

/** The clock behind app campaigns: one job of the cluster’s, every ten seconds. */
describe('the app campaign clock', () => {
  it('runs the app engine on the cluster’s clock, and stops with the others', async () => {
    const stopAll = startCampaignJobs();
    const app = jobs.filter((job) => job.operation === 'app');
    expect(app).toEqual([expect.objectContaining({ component: 'campaigns', intervalMs: APP_TICK_MS })]);
    await app[0].run();
    expect(runAppEngine).toHaveBeenCalledWith(APP_TICK_MS, expect.any(Date));
    stopAll();
    expect(stop).toHaveBeenCalledTimes(jobs.length);
  });
});
