jest.mock('../../storage/clickstreamBlobs', () => ({ deleteClickstreamBlob: jest.fn() }));

import { AppEventModel } from '../../../appEvent.model';
import { DATA_TYPE_BY_KEY, type ClickstreamDataType } from '../../data/clickstreamDataTypes';
import { cleanupByRetention, cleanupType, type CleanupContext } from '../../data/clickstreamRetention';
import { HeatmapCellModel } from '../../heatmap/clickstreamHeatmap.model';
import { ReplayChunkModel } from '../../replay/clickstreamReplay.model';
import { deleteClickstreamBlob } from '../../storage/clickstreamBlobs';

/**
 * Retention cleanup per data type: rows older than the policy go (files
 * first), field-level types lose only their fields, and a run stops cleanly at
 * its deadline, on cancel, or when every file of a batch fails.
 */

const NOW = new Date('2026-12-02T10:00:00Z');
const DAY = 24 * 3_600_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
const deleteBlob = deleteClickstreamBlob as jest.MockedFunction<typeof deleteClickstreamBlob>;

const typeOf = (key: string): ClickstreamDataType => {
  const type = DATA_TYPE_BY_KEY.get(key);
  if (!type) throw new Error(`No data type ${key}`);
  return type;
};

const ctx = (over: Partial<CleanupContext> = {}): CleanupContext => ({
  dryRun: false,
  batchSize: 1,
  deadline: Date.now() + 60_000,
  isCancelled: async () => false,
  ...over,
});

let counter = 0;
const event = (over: Record<string, unknown>) => {
  counter += 1;
  return { device_id: 'device-ret', event_type: 'EVENT', event_name: 'element_tap', client_event_id: `ret-${counter}`, data_class: 'RAW', occurred_at: daysAgo(40), ...over };
};

const chunk = (seq: number, file: string, startedDaysAgo: number) => ({
  session_id: 's-ret', kind: 'DOM', seq, device_id: 'device-ret', started_at: daysAgo(startedDaysAgo), ended_at: daysAgo(startedDaysAgo), bytes: 100 * (seq + 1), file,
});

beforeEach(() => deleteBlob.mockResolvedValue(undefined));

describe('cleanupType — rows', () => {
  it('deletes the type’s rows older than its policy, batch by batch, and nothing else', async () => {
    await AppEventModel.create([event({}), event({ occurred_at: daysAgo(31) }), event({ occurred_at: daysAgo(29) }), event({ data_class: 'BASIC', event_name: 'screen_view' })]);

    const result = await cleanupType(typeOf('raw_clickstream'), 30, ctx(), NOW);

    expect(result).toMatchObject({ data_type: 'raw_clickstream', cutoff: daysAgo(30).toISOString(), matched: 2, removed: 2, files: 0, failed: 0, finished: true });
    const left = await AppEventModel.find().select('data_class occurred_at').lean();
    expect(left).toHaveLength(2);
    expect(left.map((row) => row.data_class).sort()).toEqual(['BASIC', 'RAW']);
  });

  it('only counts on a dry run', async () => {
    await AppEventModel.create([event({}), event({})]);
    expect(await cleanupType(typeOf('raw_clickstream'), 30, ctx({ dryRun: true }), NOW)).toMatchObject({ matched: 2, removed: 0, finished: true });
    expect(await AppEventModel.countDocuments()).toBe(2);
  });

  it('removes only the fields of a field-level type, keeping the events', async () => {
    await AppEventModel.create([event({ micro: { x: 0.3, network_type: 'wifi' } }), event({ micro: { network_type: 'cellular' }, occurred_at: daysAgo(2) })]);
    const result = await cleanupType(typeOf('network_metadata'), 7, ctx(), NOW);
    expect(result).toMatchObject({ matched: 1, removed: 1, finished: true });
    const rows = await AppEventModel.find().sort({ occurred_at: 1 }).lean();
    expect(rows.map((row) => row.micro)).toEqual([{ x: 0.3 }, { network_type: 'cellular' }]);
  });

  it('compares calendar-day rollups by their YYYY-MM-DD date', async () => {
    const cell = { platform: 'android', screen: 'Home', layout_key: 'v1|phone|portrait', kind: 'TAP', bx: 1, by: 1, count: 3 };
    await HeatmapCellModel.create([{ ...cell, date: '2025-11-01' }, { ...cell, date: '2026-11-30' }]);
    expect(await cleanupType(typeOf('heatmap_aggregates'), 365, ctx(), NOW)).toMatchObject({ matched: 1, removed: 1 });
    expect((await HeatmapCellModel.find().lean()).map((row) => row.date)).toEqual(['2026-11-30']);
  });
});

describe('cleanupType — files', () => {
  it('deletes each file before its row, keeping the row of a file that could not go', async () => {
    deleteBlob.mockImplementation(async (name: string) => {
      if (name === 'stuck.json.gz') throw new Error('disk busy');
    });
    await ReplayChunkModel.create([chunk(0, 'a.json.gz', 10), chunk(1, 'stuck.json.gz', 10), chunk(2, 'b.json.gz', 10), chunk(3, 'fresh.json.gz', 1)]);

    const result = await cleanupType(typeOf('session_replays'), 7, ctx({ batchSize: 10 }), NOW);

    // The first batch frees a and b; the next holds only the stuck file, fails again, and the run reports it unfinished.
    expect(result).toMatchObject({ matched: 3, removed: 2, files: 2, failed: 2, bytes: 100 + 300, finished: false });
    expect(deleteBlob.mock.calls.map(([name]) => name).sort()).toEqual(['a.json.gz', 'b.json.gz', 'stuck.json.gz', 'stuck.json.gz']);
    expect((await ReplayChunkModel.find().lean()).map((row) => row.file).sort()).toEqual(['fresh.json.gz', 'stuck.json.gz']);
  });

  it('finishes when every file goes', async () => {
    await ReplayChunkModel.create([chunk(0, 'a.json.gz', 10), chunk(1, 'b.json.gz', 10)]);
    expect(await cleanupType(typeOf('session_replays'), 7, ctx(), NOW)).toMatchObject({ matched: 2, removed: 2, files: 2, failed: 0, bytes: 300, finished: true });
    expect(await ReplayChunkModel.countDocuments()).toBe(0);
  });

  it('stops instead of looping for ever when every file of a batch fails', async () => {
    deleteBlob.mockRejectedValue(new Error('read-only'));
    await ReplayChunkModel.create([chunk(0, 'x.json.gz', 10), chunk(1, 'y.json.gz', 10)]);
    expect(await cleanupType(typeOf('session_replays'), 7, ctx({ batchSize: 10 }), NOW)).toMatchObject({ matched: 2, removed: 0, failed: 2, finished: false });
    expect(await ReplayChunkModel.countDocuments()).toBe(2);
  });
});

describe('cleanupType — bounded runs', () => {
  it('leaves the rest for next time once the deadline has passed', async () => {
    await AppEventModel.create([event({}), event({})]);
    expect(await cleanupType(typeOf('raw_clickstream'), 30, ctx({ deadline: Date.now() - 1 }), NOW)).toMatchObject({ matched: 2, removed: 0, finished: false });
    expect(await AppEventModel.countDocuments()).toBe(2);
  });

  it('stops between batches when the run is cancelled', async () => {
    await AppEventModel.create([event({}), event({}), event({})]);
    let checks = 0;
    const result = await cleanupType(typeOf('raw_clickstream'), 30, ctx({ isCancelled: async () => { checks += 1; return checks > 1; } }), NOW);
    expect(result).toMatchObject({ matched: 3, removed: 1, finished: false });
    expect(await AppEventModel.countDocuments()).toBe(2);
  });
});

describe('cleanupByRetention', () => {
  it('cleans only the types of the named policies, and skips a policy with no days', async () => {
    await AppEventModel.create([event({}), event({ data_class: 'PERFORMANCE', event_name: 'screen_load' })]);
    const results = await cleanupByRetention({ raw_clickstream: 30, performance_logs: 30 }, ['raw_clickstream'], ctx());
    expect(results.map((row) => [row.data_type, row.removed])).toEqual([['raw_clickstream', 1]]);
    expect(await AppEventModel.countDocuments({ data_class: 'PERFORMANCE' })).toBe(1);

    const none = await cleanupByRetention({ raw_clickstream: 0 }, ['raw_clickstream'], ctx());
    expect(none).toEqual([]);
  });
});
