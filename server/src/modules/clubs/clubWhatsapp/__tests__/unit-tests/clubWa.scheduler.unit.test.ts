import { startClusterJob } from '@utils/clusterJob';
import { startClubWaDispatcher } from '../../clubWa.scheduler';
import { runClubWaTick } from '../../clubWa.dispatch';

jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn(() => () => undefined) }));
jest.mock('../../clubWa.dispatch', () => ({ runClubWaTick: jest.fn() }));

it('drains club WhatsApp events every 30 seconds on the scheduler leader', () => {
  const stop = startClubWaDispatcher();
  expect(startClusterJob).toHaveBeenCalledWith({ component: 'club-whatsapp', operation: 'dispatch', firstDelayMs: 30_000, intervalMs: 30_000, run: runClubWaTick });
  expect(typeof stop).toBe('function');
});
