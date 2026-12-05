/**
 * App Downloads › Sync now and Backfill, run on the App Insights sync so the
 * pages and the MCP share one lock and one log. A backfill is refused only
 * when nothing at all could start; a store that could not is named.
 */
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../appInsights/appInsights.sync', () => ({ startManualSync: jest.fn(), startBackfill: jest.fn() }));
jest.mock('../../appDownloads/appInstall.record', () => ({ seedInstallsFromSessions: jest.fn() }));

import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { startBackfill, startManualSync } from '../../appInsights/appInsights.sync';
import { seedInstallsFromSessions } from '../../appDownloads/appInstall.record';
import { backfillDownloads, syncDownloads } from '../../appDownloads/appDownloads.actions';

const busy = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(startManualSync).mockResolvedValue(undefined);
  jest.mocked(startBackfill).mockResolvedValue(undefined);
  jest.mocked(seedInstallsFromSessions).mockResolvedValue(0);
});

describe('syncDownloads', () => {
  it('syncs the one store asked for, recording who asked', async () => {
    await syncDownloads('APP_STORE', 'staff-1');
    expect(startManualSync).toHaveBeenCalledWith(['APP_STORE'], 'staff-1');
  });

  it('syncs both stores when none is named', async () => {
    await syncDownloads(null, 'staff-1');
    expect(startManualSync).toHaveBeenLastCalledWith(['GOOGLE_PLAY', 'APP_STORE'], 'staff-1');
    await syncDownloads(undefined, 'staff-2');
    expect(startManualSync).toHaveBeenLastCalledWith(['GOOGLE_PLAY', 'APP_STORE'], 'staff-2');
  });

  it('passes a refusal from the sync through', async () => {
    jest.mocked(startManualSync).mockRejectedValue(busy('GOOGLE_PLAY is already syncing'));
    await expect(syncDownloads('GOOGLE_PLAY', 'staff-1')).rejects.toMatchObject({ message: 'GOOGLE_PLAY is already syncing' });
  });
});

describe('backfillDownloads', () => {
  it('starts each store on its own and rebuilds first opens, logging who asked', async () => {
    jest.mocked(seedInstallsFromSessions).mockResolvedValue(12);

    const result = await backfillDownloads(null, true, 'staff-1');

    expect(result).toEqual({ stores_started: ['GOOGLE_PLAY', 'APP_STORE'], skipped: [], observed_installs_seeded: 12 });
    expect(jest.mocked(startBackfill).mock.calls).toEqual([
      [['GOOGLE_PLAY'], 'staff-1'],
      [['APP_STORE'], 'staff-1'],
    ]);
    expect(logs.server.info).toHaveBeenCalledWith('appDownloads', 'seedInstalls', { seeded: 12, by: 'staff-1' });
  });

  it('backfills only the named store and leaves first opens alone when told to', async () => {
    const result = await backfillDownloads('APP_STORE', false, 'staff-1');

    expect(result).toEqual({ stores_started: ['APP_STORE'], skipped: [], observed_installs_seeded: null });
    expect(startBackfill).toHaveBeenCalledTimes(1);
    expect(startBackfill).toHaveBeenCalledWith(['APP_STORE'], 'staff-1');
    expect(seedInstallsFromSessions).not.toHaveBeenCalled();
    expect(logs.server.info).not.toHaveBeenCalled();
  });

  it('names a store that could not start and still starts the other', async () => {
    jest.mocked(startBackfill).mockRejectedValueOnce(busy('GOOGLE_PLAY is already syncing'));

    const result = await backfillDownloads(undefined, false, 'staff-1');

    expect(result).toEqual({ stores_started: ['APP_STORE'], skipped: ['GOOGLE_PLAY is already syncing'], observed_installs_seeded: null });
  });

  it('succeeds when every store is skipped but first opens were rebuilt, even when none were found', async () => {
    jest
      .mocked(startBackfill)
      .mockRejectedValueOnce(busy('GOOGLE_PLAY is not configured'))
      .mockRejectedValueOnce(busy('APP_STORE is not configured'));

    const result = await backfillDownloads(null, true, 'staff-1');

    expect(result).toEqual({
      stores_started: [],
      skipped: ['GOOGLE_PLAY is not configured', 'APP_STORE is not configured'],
      observed_installs_seeded: 0,
    });
  });

  it('refuses with every reason when nothing at all could start', async () => {
    jest
      .mocked(startBackfill)
      .mockRejectedValueOnce(busy('GOOGLE_PLAY is not configured'))
      .mockRejectedValueOnce(busy('APP_STORE is already syncing'));

    await expect(backfillDownloads(null, false, 'staff-1')).rejects.toMatchObject({
      message: 'GOOGLE_PLAY is not configured APP_STORE is already syncing',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(seedInstallsFromSessions).not.toHaveBeenCalled();
  });

  it('stops on an unexpected failure instead of filing it as skipped', async () => {
    jest.mocked(startBackfill).mockRejectedValueOnce(new Error('database unreachable'));

    await expect(backfillDownloads(null, true, 'staff-1')).rejects.toThrow('database unreachable');
    expect(startBackfill).toHaveBeenCalledTimes(1);
    expect(seedInstallsFromSessions).not.toHaveBeenCalled();
  });
});
