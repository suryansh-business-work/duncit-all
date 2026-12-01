jest.mock('../../competitor.jobs', () => ({ syncPass: jest.fn(), analysisPass: jest.fn(), discoveryPass: jest.fn() }));
jest.mock('../../competitor.settings', () => ({ ...jest.requireActual('../../competitor.settings'), loadCompetitorSettings: jest.fn() }));
jest.mock('../../../igLeads/igLead.serper', () => ({ serperReady: jest.fn() }));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import { logs } from '@observability/log';
import { startClusterJob, type ClusterJob } from '@utils/clusterJob';
import { serperReady } from '../../../igLeads/igLead.serper';
import { analysisPass, discoveryPass, syncPass } from '../../competitor.jobs';
import { competitorPass, FIRST_DELAY_MS, startCompetitorScheduler, TICK_MS } from '../../competitor.scheduler';
import { COMPETITOR_SETTING_DEFAULTS, loadCompetitorSettings, type CompetitorSettings } from '../../competitor.settings';

/** What runs by itself: each kind of work on its own switch, and one failing never holding back the others. */

const NOW = new Date('2026-12-01T06:00:00Z');
const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
const settings = (over: Partial<CompetitorSettings> = {}) => {
  const value = { ...COMPETITOR_SETTING_DEFAULTS, ...over };
  (loadCompetitorSettings as jest.Mock).mockResolvedValue(value);
  return value;
};

beforeEach(() => {
  for (const mock of [syncPass, analysisPass, discoveryPass]) (mock as jest.Mock).mockReset().mockResolvedValue(true);
  (serperReady as jest.Mock).mockResolvedValue(true);
});

describe('one pass', () => {
  it('reads, compares and searches when everything is on', async () => {
    const all = settings();
    await competitorPass(NOW);
    expect(syncPass).toHaveBeenCalledWith(all, NOW);
    expect(analysisPass).toHaveBeenCalledWith(NOW);
    expect(discoveryPass).toHaveBeenCalledWith(all, NOW);
  });

  it.each<[Partial<CompetitorSettings>, number, number, number]>([
    [{ sync_enabled: false }, 0, 1, 1],
    [{ analysis_enabled: false }, 1, 0, 1],
    [{ discovery_enabled: false }, 1, 1, 0],
    [{ sync_enabled: false, analysis_enabled: false, discovery_enabled: false }, 0, 0, 0],
  ])('with %p runs only what is on', async (over, reads, compares, searches) => {
    settings(over);
    await competitorPass(NOW);
    expect(syncPass).toHaveBeenCalledTimes(reads);
    expect(analysisPass).toHaveBeenCalledTimes(compares);
    expect(discoveryPass).toHaveBeenCalledTimes(searches);
  });

  it('does not search without the search key', async () => {
    settings();
    (serperReady as jest.Mock).mockResolvedValue(false);
    await competitorPass(NOW);
    expect(discoveryPass).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('goes on when one fails, and logs it', async () => {
    settings();
    (syncPass as jest.Mock).mockRejectedValue(new Error('reads broke'));
    (analysisPass as jest.Mock).mockRejectedValue(new Error('compare broke'));
    await competitorPass(NOW);
    expect(discoveryPass).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.map(([component, operation]) => [component, operation])).toEqual([
      ['marketing-competitors', 'sync'],
      ['marketing-competitors', 'analysis'],
    ]);
  });
});

it('runs every fifteen minutes on the scheduler leader, and can be stopped', async () => {
  settings();
  const stop = () => undefined;
  (startClusterJob as jest.Mock).mockReturnValue(stop);
  expect(startCompetitorScheduler()).toBe(stop);
  const job = (startClusterJob as jest.Mock).mock.calls[0][0] as ClusterJob;
  expect(job).toMatchObject({ component: 'marketing-competitors', operation: 'pass', intervalMs: 15 * 60_000, firstDelayMs: FIRST_DELAY_MS });
  expect(job.intervalMs).toBe(TICK_MS);
  await job.run();
  expect(syncPass).toHaveBeenCalledWith(expect.anything(), expect.any(Date));
});
