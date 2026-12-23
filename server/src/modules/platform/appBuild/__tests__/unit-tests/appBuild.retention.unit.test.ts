import { filesOf, keptBuilds, KEEP_SUCCESSFUL, type RetentionRow } from '../../appBuild.retention';
import { startBuildRetentionScheduler } from '../../appBuild.retention.scheduler';
import { pruneOldBuilds } from '../../appBuild.retention';
import { startClusterJob } from '@utils/clusterJob';

jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));
jest.mock('../../appBuild.retention', () => ({ ...jest.requireActual('../../appBuild.retention'), pruneOldBuilds: jest.fn() }));

let seq = 0;
const row = (over: Partial<RetentionRow> = {}): RetentionRow =>
  ({
    _id: `id-${++seq}`,
    build_no: `DUN-BLD-${String(seq).padStart(6, '0')}`,
    app: 'DUNCIT',
    app_env: 'PRODUCTION',
    platform: 'ANDROID',
    status: 'SUCCESS',
    artifacts: [],
    artifact_file_id: '',
    play_releases: [],
    app_store_releases: [],
    ...over,
  }) as RetentionRow;

const names = (set: Set<RetentionRow>) => [...set].map((r) => r.build_no).sort();

describe('keptBuilds', () => {
  beforeEach(() => {
    seq = 0;
  });

  it('keeps the newest two successful builds of a track by build sequence, whatever order the rows come in', () => {
    const rows = [row(), row(), row(), row()];
    expect(KEEP_SUCCESSFUL).toBe(2);
    expect(names(keptBuilds([...rows].reverse()))).toEqual(['DUN-BLD-000003', 'DUN-BLD-000004']);
  });

  it('counts each app, environment and platform separately, and treats a missing app or environment as the member app in production', () => {
    const legacy = row({ app: undefined, app_env: undefined });
    const prod = [row(), row()];
    const staging = row({ app_env: 'STAGING' });
    const ios = row({ platform: 'IOS' });
    const crm = row({ app: 'CRM' });
    const kept = keptBuilds([legacy, ...prod, staging, ios, crm]);
    expect(kept.has(legacy)).toBe(false);
    expect(prod.every((r) => kept.has(r))).toBe(true);
    expect([staging, ios, crm].every((r) => kept.has(r))).toBe(true);
  });

  it('never drops a build that is queued, running, or being pushed to a store, and never keeps a failed one', () => {
    const queued = row({ status: 'QUEUED' });
    const running = row({ status: 'RUNNING' });
    const pushingIos = row({ platform: 'IOS', app_store_releases: [{ status: 'PUSHING' }] as RetentionRow['app_store_releases'] });
    const failed = row({ status: 'FAILED' });
    const newer = [row(), row(), row({ platform: 'IOS' }), row({ platform: 'IOS' })];
    const kept = keptBuilds([queued, running, pushingIos, failed, ...newer]);
    expect(kept.has(queued)).toBe(true);
    expect(kept.has(running)).toBe(true);
    expect(kept.has(pushingIos)).toBe(true);
    expect(kept.has(failed)).toBe(false);
  });

  it('keeps only the newest build that reached a store, even when it is older than the kept successes', () => {
    const released = (over: Partial<RetentionRow> = {}) => row({ play_releases: [{ status: 'RELEASED' }] as RetentionRow['play_releases'], ...over });
    const olderRelease = released();
    const newestRelease = released();
    const failedPush = row({ play_releases: [{ status: 'FAILED' }] as RetentionRow['play_releases'] });
    const newer = [row(), row()];
    const kept = keptBuilds([olderRelease, newestRelease, failedPush, ...newer]);
    expect(kept.has(newestRelease)).toBe(true);
    expect(kept.has(olderRelease)).toBe(false);
    expect(kept.has(failedPush)).toBe(false);
  });

  it('honours another keep count, and orders a build number without digits as the oldest', () => {
    const odd = row({ build_no: 'LEGACY' });
    const newest = row();
    const kept = keptBuilds([newest, odd], 1);
    expect(kept.has(newest)).toBe(true);
    expect(kept.has(odd)).toBe(false);
  });
});

describe('filesOf', () => {
  it('lists every stored artifact once, with the single file of an older row, and skips artifacts that were never stored', () => {
    const artifacts = [
      { kind: 'APK', file_id: 'a.apk' },
      { kind: 'AAB', file_id: 'a.aab' },
      { kind: 'AAB', file_id: '' },
    ] as RetentionRow['artifacts'];
    expect(filesOf({ artifacts, artifact_file_id: 'a.apk' })).toEqual(['a.apk', 'a.aab']);
    expect(filesOf({ artifacts: undefined as unknown as RetentionRow['artifacts'], artifact_file_id: 'old.ipa' })).toEqual(['old.ipa']);
    expect(filesOf({ artifacts: [], artifact_file_id: '' })).toEqual([]);
  });
});

describe('startBuildRetentionScheduler', () => {
  it('prunes every six hours, first ten minutes after start, and returns the stopper', async () => {
    const stop = jest.fn();
    (startClusterJob as jest.Mock).mockReturnValue(stop);
    expect(startBuildRetentionScheduler()).toBe(stop);
    const job = (startClusterJob as jest.Mock).mock.calls[0][0];
    expect(job).toMatchObject({ component: 'appBuild', operation: 'retention', firstDelayMs: 600_000, intervalMs: 21_600_000 });
    (pruneOldBuilds as jest.Mock).mockResolvedValue({ builds: 1, files: 2, orphans: 0 });
    await expect(job.run()).resolves.toEqual({ builds: 1, files: 2, orphans: 0 });
    expect(pruneOldBuilds).toHaveBeenCalledWith();
  });
});
