import { ActiveUserPingModel } from '../../../activeUser.model';
import { purgeExpiredAnalytics } from '../../../analytics.retention';
import { AppEventModel } from '../../../appEvent.model';
import { AppSessionModel } from '../../../appSession.model';
import { ClickstreamSettingsModel } from '../../config/clickstreamConfig.model';
import { forgetConfigState, loadSettingsDocument } from '../../config/clickstreamConfig.store';
import { aggregateHeatmapDay } from '../../heatmap/clickstreamHeatmap.aggregate';
import { HeatmapCellModel, ScrollDepthCellModel } from '../../heatmap/clickstreamHeatmap.model';

const DAY = 24 * 3_600_000;
let counter = 0;

const event = (over: Record<string, unknown>) => {
  counter += 1;
  return {
    device_id: 'device-hm',
    event_type: 'CLICK',
    event_name: 'element_click',
    client_event_id: `hm-${counter}`,
    session_id: 's-hm-1',
    platform: 'android',
    app_version: '1.87.0',
    screen_name: 'Home',
    data_class: 'BASIC',
    occurred_at: new Date('2026-11-20T08:00:00Z'),
    micro: { x: 0.5, y: 0.5, viewport_w: 390 },
    ...over,
  };
};

beforeEach(() => forgetConfigState());

describe('aggregateHeatmapDay', () => {
  it('counts touches per square and the deepest scroll per session, and a rerun replaces rather than adds', async () => {
    await AppEventModel.create([
      event({}),
      event({ micro: { x: 0.51, y: 0.505, viewport_w: 390 } }),
      event({ event_name: 'rage_click', data_class: 'RAW' }),
      // Off the grid, without a screen, or on another day: not drawn.
      event({ micro: { x: 1.5, y: 0.5 } }),
      event({ screen_name: '' }),
      event({ occurred_at: new Date('2026-11-21T00:00:00Z') }),
      event({ event_name: 'scroll_ended', data_class: 'RAW', micro: { max_scroll_depth: 45, viewport_w: 390 } }),
      event({ event_name: 'scroll_ended', data_class: 'RAW', micro: { max_scroll_depth: 72, viewport_w: 390 } }),
      event({ event_name: 'scroll_ended', data_class: 'RAW', session_id: 's-hm-2', micro: { max_scroll_depth: 30, viewport_w: 390 } }),
    ]);
    const cell = { platform: 'android', screen: 'Home', layout_key: 'v1|phone|portrait', kind: 'TAP', bx: 0, by: 0, count: 99 };
    await HeatmapCellModel.create([{ ...cell, date: '2026-11-20' }, { ...cell, date: '2026-11-19' }]);

    const first = await aggregateHeatmapDay('2026-11-20');
    const second = await aggregateHeatmapDay('2026-11-20');

    expect(first).toEqual({ date: '2026-11-20', cells: 2, scroll_bands: 2 });
    expect(second).toEqual(first);
    const cells = await HeatmapCellModel.find({ date: '2026-11-20' }).sort({ kind: 1 }).lean();
    expect(cells.map((row) => [row.kind, row.layout_key, row.app_version, row.bx, row.by, row.count])).toEqual([
      ['RAGE', 'v1|phone|portrait', '1.87.0', 20, 40, 1],
      ['TAP', 'v1|phone|portrait', '1.87.0', 20, 40, 2],
    ]);
    expect(await HeatmapCellModel.countDocuments({ date: '2026-11-19' })).toBe(1);
    const bands = await ScrollDepthCellModel.find({ date: '2026-11-20' }).sort({ band: 1 }).lean();
    expect(bands.map((row) => [row.band, row.sessions])).toEqual([[30, 1], [70, 1]]);
  });

  it('empties a day with nothing left to draw', async () => {
    await HeatmapCellModel.create({ date: '2026-11-20', platform: 'android', screen: 'Home', layout_key: 'v1|phone|portrait', kind: 'TAP', bx: 0, by: 0, count: 4 });
    expect(await aggregateHeatmapDay('2026-11-20')).toEqual({ date: '2026-11-20', cells: 0, scroll_bands: 0 });
    expect(await HeatmapCellModel.countDocuments()).toBe(0);
  });
});

describe('purgeExpiredAnalytics with the configured retention', () => {
  const now = new Date('2026-12-02T00:00:00Z');
  const ago = (days: number) => new Date(now.getTime() - days * DAY);

  async function setRetention(retention: Record<string, number>) {
    await loadSettingsDocument();
    const set = Object.fromEntries(Object.entries(retention).map(([key, days]) => [`retention.${key}`, days]));
    await ClickstreamSettingsModel.updateOne({ environment: 'staging' }, { $set: set });
    forgetConfigState();
  }

  async function seed() {
    await AppEventModel.create([event({ occurred_at: ago(120), client_event_id: 'old' }), event({ occurred_at: ago(80), client_event_id: 'kept' })]);
    await AppSessionModel.create([
      { session_id: 'old-session', device_id: 'd', started_at: ago(61), ended_at: ago(60) },
      { session_id: 'kept-session', device_id: 'd', started_at: ago(41), ended_at: ago(40) },
    ]);
    await ActiveUserPingModel.create([
      { device_id: 'ping-d', date_ymd: ago(120).toISOString().slice(0, 10) },
      { device_id: 'ping-d', date_ymd: ago(80).toISOString().slice(0, 10) },
    ]);
  }

  it('keeps events for the Basic Events window and sessions for the Session Metadata window', async () => {
    await setRetention({ basic_events: 100, raw_clickstream: 30, performance_logs: 30, error_sessions: 30, session_metadata: 50 });
    await seed();

    expect(await purgeExpiredAnalytics(now)).toBe(3);

    expect((await AppEventModel.find().lean()).map((row) => row.client_event_id)).toEqual(['kept']);
    expect((await AppSessionModel.find().lean()).map((row) => row.session_id)).toEqual(['kept-session']);
    expect(await ActiveUserPingModel.countDocuments({ device_id: 'ping-d' })).toBe(1);
  });

  it('never deletes an event before the longest window any kind of event is kept', async () => {
    await setRetention({ basic_events: 100, raw_clickstream: 200, session_metadata: 50 });
    await seed();

    await purgeExpiredAnalytics(now);

    expect(await AppEventModel.countDocuments()).toBe(2);
    expect(await AppSessionModel.countDocuments()).toBe(1);
  });

  it('falls back to 395 days with the shipped defaults', async () => {
    await AppEventModel.create([event({ occurred_at: ago(396), client_event_id: 'ancient' }), event({ occurred_at: ago(394), client_event_id: 'year-old' })]);
    await purgeExpiredAnalytics(now);
    expect((await AppEventModel.find().lean()).map((row) => row.client_event_id)).toEqual(['year-old']);
  });
});
