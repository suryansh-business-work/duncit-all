import { loadCoverage } from '../../appDownloads/appDownloads.coverage';
import { platformBreakdown } from '../../appDownloads/appDownloads.breakdown';
import { todayDownloads } from '../../appDownloads/appDownloads.summary';
import { liveDownloads, resetDownloadCache } from '../../liveUsers/liveUsers.downloads';
import { liveWindow } from '../../liveUsers/liveUsers.window';

/**
 * The dashboard reads store downloads only through App Downloads, for the
 * period's store days and the chosen store, keeps them five minutes, and has
 * none for the member web.
 */

jest.mock('../../appDownloads/appDownloads.coverage', () => ({
  DOWNLOAD_PLATFORMS: ['ANDROID', 'IOS'],
  loadCoverage: jest.fn(),
}));
jest.mock('../../appDownloads/appDownloads.breakdown', () => ({ platformBreakdown: jest.fn() }));
jest.mock('../../appDownloads/appDownloads.summary', () => ({ todayDownloads: jest.fn() }));

const NOW = new Date('2026-12-05T08:00:00.000Z');
const ZONE = 'Asia/Kolkata';

beforeEach(() => {
  resetDownloadCache();
  jest.mocked(platformBreakdown).mockReset().mockResolvedValue({ marker: 'range' } as never);
  jest.mocked(todayDownloads).mockReset().mockResolvedValue({ marker: 'today' } as never);
  jest.mocked(loadCoverage).mockReset().mockResolvedValue([
    { platform: 'ANDROID', firstDay: '2025-03-10' },
    { platform: 'IOS', firstDay: '2025-01-02' },
  ] as never);
});

describe('liveDownloads', () => {
  it('reads both stores over the period’s store days', async () => {
    const result = await liveDownloads(liveWindow('LAST_7_DAYS', NOW, ZONE));
    expect(result).toEqual({ range: { marker: 'range' }, today: { marker: 'today' } });
    expect(platformBreakdown).toHaveBeenCalledWith({ from: '2026-11-29', to: '2026-12-05' }, ['ANDROID', 'IOS']);
    expect(todayDownloads).toHaveBeenCalledWith(['ANDROID', 'IOS'], NOW);
  });

  it('reads one store for the Android or iOS filter', async () => {
    await liveDownloads(liveWindow('TODAY', NOW, ZONE), 'IOS');
    expect(platformBreakdown).toHaveBeenCalledWith({ from: '2026-12-05', to: '2026-12-05' }, ['IOS']);
  });

  it('reads all time from the first day the chosen stores’ history holds', async () => {
    await liveDownloads(liveWindow('ALL_TIME', NOW, ZONE));
    expect(platformBreakdown).toHaveBeenCalledWith({ from: '2025-01-02', to: '2026-12-05' }, ['ANDROID', 'IOS']);
    resetDownloadCache();
    await liveDownloads(liveWindow('ALL_TIME', NOW, ZONE), 'ANDROID');
    expect(platformBreakdown).toHaveBeenLastCalledWith({ from: '2025-03-10', to: '2026-12-05' }, ['ANDROID']);
  });

  it('reads all time as today alone when no history exists yet', async () => {
    jest.mocked(loadCoverage).mockResolvedValue([{ platform: 'ANDROID', firstDay: null }, { platform: 'IOS', firstDay: null }] as never);
    await liveDownloads(liveWindow('ALL_TIME', NOW, ZONE));
    expect(platformBreakdown).toHaveBeenCalledWith({ from: '2026-12-05', to: '2026-12-05' }, ['ANDROID', 'IOS']);
  });

  it('has no store downloads for the member web', () => {
    expect(liveDownloads(liveWindow('TODAY', NOW, ZONE), 'MWEB')).toBeNull();
    expect(platformBreakdown).not.toHaveBeenCalled();
  });

  it('keeps a reading five minutes, then reads again', async () => {
    await liveDownloads(liveWindow('TODAY', NOW, ZONE));
    await liveDownloads(liveWindow('TODAY', new Date(NOW.getTime() + 4 * 60_000), ZONE));
    expect(platformBreakdown).toHaveBeenCalledTimes(1);
    await liveDownloads(liveWindow('TODAY', new Date(NOW.getTime() + 5 * 60_000), ZONE));
    expect(platformBreakdown).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed reading', async () => {
    jest.mocked(platformBreakdown).mockRejectedValueOnce(new Error('store sync down'));
    await expect(liveDownloads(liveWindow('TODAY', NOW, ZONE))).rejects.toThrow('store sync down');
    await expect(liveDownloads(liveWindow('TODAY', NOW, ZONE))).resolves.toEqual({ range: { marker: 'range' }, today: { marker: 'today' } });
  });
});
