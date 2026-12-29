import { startClusterJob, type ClusterJob } from '@utils/clusterJob';
import { configuredAdAccounts } from '../../../boost/boost.config';
import { startMetaAdsScheduler } from '../../metaAds.sync';

jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));
jest.mock('../../../boost/boost.config', () => ({ configuredAdAccounts: jest.fn(async () => []) }));

it('reads Meta every six hours, once across the cluster', async () => {
  startMetaAdsScheduler();
  const job = (startClusterJob as jest.Mock).mock.calls[0][0] as ClusterJob;
  expect(job).toMatchObject({ component: 'meta-ads-sync', firstDelayMs: 3 * 60 * 1000, intervalMs: 6 * 60 * 60 * 1000 });
  await job.run();
  expect(configuredAdAccounts).toHaveBeenCalledTimes(1);
});
