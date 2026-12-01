/**
 * The percentage shown while a source syncs, and when a source syncs by itself.
 */
import { INTEL_SETTINGS_DEFAULTS } from '../../settings/intelSettings.defaults';
import { SyncProgress, type ProgressState } from '../../sync/intelSync.progress';
import { isFullDue, nextSyncAt, scheduleOf } from '../../sync/intelSync.schedule';

function tracked() {
  const seen: ProgressState[] = [];
  const progress = new SyncProgress((state) => seen.push(state));
  return { progress, seen, percents: () => seen.map((s) => s.percent) };
}

describe('SyncProgress', () => {
  it('starts at 0 and has not begun reading', () => {
    expect(new SyncProgress().state).toEqual({ percent: 0, stage: 'STARTING', item: '' });
  });

  it('turns a driver’s own share into a share of the whole run', () => {
    const { progress } = tracked();
    const slice = progress.slice(0, 0.8);
    slice.set(0.5, 'pods');
    expect(progress.state).toEqual({ percent: 40, stage: 'READING', item: 'pods' });
    slice.part(3, 4).set(0.5);
    expect(progress.state).toEqual({ percent: 70, stage: 'READING', item: 'pods' });
    slice.between(0.9, 1).part(0, 2).set(1, 'done');
    expect(progress.state).toEqual({ percent: 76, stage: 'READING', item: 'done' });
  });

  it('never goes back, and reports only what changed', () => {
    const { progress, seen } = tracked();
    const slice = progress.slice(0, 1);
    for (const fraction of [0.6, 0.6, 0.2]) slice.set(fraction, 'a');
    expect(seen).toHaveLength(1);
    expect(progress.state.percent).toBe(60);
    slice.set(0.2, 'b');
    expect(seen.map((s) => [s.percent, s.item])).toEqual([[60, 'a'], [60, 'b']]);
  });

  it('is never 100 while it runs, whatever a driver reports', () => {
    const { progress } = tracked();
    const slice = progress.slice(0, 1);
    slice.set(-3);
    expect(progress.state.percent).toBe(0);
    slice.set(7);
    expect(progress.state.percent).toBe(99);
  });

  it('copes with nothing to divide', () => {
    const { progress } = tracked();
    progress.slice(0, 1).part(0, 0).set(1);
    expect(progress.state.percent).toBe(99);
  });

  it('keeps the percentage when the clean-up starts, and forgets what was being read', () => {
    const { progress } = tracked();
    progress.slice(0, 0.97).set(1, 'users');
    progress.stage('CLEANING');
    expect(progress.state).toEqual({ percent: 97, stage: 'CLEANING', item: '' });
  });

  it('cuts a very long item', () => {
    const { progress } = tracked();
    progress.slice(0, 1).set(0.1, 'x'.repeat(500));
    expect(progress.state.item).toHaveLength(120);
  });
});

const settings = (over: { paused?: boolean; auto_sync?: boolean; interval_minutes?: number } = {}) => ({
  general: { ...INTEL_SETTINGS_DEFAULTS.general, auto_sync: over.auto_sync ?? true },
  sync: { ...INTEL_SETTINGS_DEFAULTS.sync, paused: over.paused ?? false, interval_minutes: over.interval_minutes ?? 60 },
});
const NOW = Date.parse('2026-12-01T08:00:00Z');
const minutes = (n: number) => new Date(NOW + n * 60_000);
const timed = (over: Partial<Parameters<typeof scheduleOf>[0]> = {}) => ({ enabled: true, sync_paused: false, last_sync_at: minutes(-15), ...over });

describe('scheduleOf', () => {
  it.each([
    ['ON', timed(), settings()],
    ['PAUSED', timed({ sync_paused: true }), settings()],
    ['PAUSED_ALL', timed(), settings({ paused: true })],
    ['OFF', timed(), settings({ auto_sync: false })],
    ['DISABLED', timed({ enabled: false, sync_paused: true }), settings({ paused: true, auto_sync: false })],
  ])('%s', (expected, connector, s) => {
    expect(scheduleOf(connector, s)).toBe(expected);
  });
});

describe('nextSyncAt', () => {
  it('is one interval after the last sync', () => {
    expect(nextSyncAt(timed(), settings(), NOW)).toEqual(minutes(45));
    expect(nextSyncAt(timed(), settings({ interval_minutes: 20 }), NOW)).toEqual(minutes(5));
  });

  it('is now for a connector that never synced or is overdue', () => {
    expect(nextSyncAt(timed({ last_sync_at: null }), settings(), NOW)).toEqual(new Date(NOW));
    expect(nextSyncAt(timed({ last_sync_at: minutes(-500) }), settings(), NOW)).toEqual(new Date(NOW));
  });

  it('is nothing for a connector that does not sync by itself', () => {
    expect(nextSyncAt(timed({ sync_paused: true }), settings(), NOW)).toBeNull();
    expect(nextSyncAt(timed(), settings({ auto_sync: false }), NOW)).toBeNull();
  });
});

describe('isFullDue', () => {
  const c = (over: Partial<Parameters<typeof isFullDue>[0]>) => ({ kind: 'MONGODB' as const, last_success_at: minutes(-30), last_full_at: minutes(-30), ...over });

  it('reads everything the first time', () => {
    expect(isFullDue(c({ last_success_at: null, kind: 'GITHUB' }), NOW)).toBe(true);
  });

  it('reads everything once a day, even though the hourly syncs in between succeed', () => {
    expect(isFullDue(c({}), NOW)).toBe(false);
    expect(isFullDue(c({ last_full_at: minutes(-25 * 60) }), NOW)).toBe(true);
    expect(isFullDue(c({ last_full_at: null }), NOW)).toBe(true);
    expect(isFullDue(c({ last_full_at: undefined }), NOW)).toBe(true);
  });

  it('does not download a GitHub repository every day: its changes say which files were deleted', () => {
    expect(isFullDue(c({ kind: 'GITHUB', last_full_at: null }), NOW)).toBe(false);
  });
});
