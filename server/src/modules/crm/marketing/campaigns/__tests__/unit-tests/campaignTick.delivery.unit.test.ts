const jobs: { component: string; operation: string; firstDelayMs: number; intervalMs: number; run: () => Promise<unknown> }[] = [];
jest.mock('@utils/clusterJob', () => ({
  startClusterJob: (job: (typeof jobs)[number]) => {
    jobs.push(job);
    return jest.fn();
  },
}));
jest.mock('@modules/platform/whatsapp/delivery/delivery.reconcile', () => ({ reconcileDue: jest.fn(() => Promise.resolve(3)) }));
jest.mock('@modules/platform/whatsapp/delivery/delivery.health', () => ({ watchHealth: jest.fn(() => Promise.resolve(1)) }));

import { watchHealth } from '@modules/platform/whatsapp/delivery/delivery.health';
import { reconcileDue } from '@modules/platform/whatsapp/delivery/delivery.reconcile';
import { startCampaignJobs } from '../../campaignTick';

/**
 * The two delivery-tracking clocks on the campaign tick: asking AiSensy about
 * messages nobody heard back about, and watching delivery tracking's health.
 * Neither ever sends anything.
 */
describe('the delivery tracking clocks', () => {
  const MINUTE = 60_000;
  let stopAll: () => void;

  beforeAll(() => {
    stopAll = startCampaignJobs();
  });
  afterAll(() => stopAll());

  it('asks AiSensy about unanswered messages every five minutes, starting four minutes in', async () => {
    const job = jobs.find((entry) => entry.operation === 'whatsappDelivery');
    expect(job).toMatchObject({ component: 'campaigns', firstDelayMs: 4 * MINUTE, intervalMs: 5 * MINUTE });
    await expect(job?.run()).resolves.toBe(3);
    expect(reconcileDue).toHaveBeenCalledWith();
  });

  it('checks delivery tracking’s health every fifteen minutes, starting six minutes in', async () => {
    const job = jobs.find((entry) => entry.operation === 'whatsappDeliveryHealth');
    expect(job).toMatchObject({ component: 'campaigns', firstDelayMs: 6 * MINUTE, intervalMs: 15 * MINUTE });
    await expect(job?.run()).resolves.toBe(1);
    expect(watchHealth).toHaveBeenCalledWith();
  });
});
