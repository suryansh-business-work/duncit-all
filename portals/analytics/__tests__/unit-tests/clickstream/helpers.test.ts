import { describe, expect, it, vi } from 'vitest';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { categoryTotals } from '../../../src/pages/clickstream/activity/GlobalActivityTab';
import { asShare, errorCode, fileStamp, platformLabel } from '../../../src/pages/clickstream/common/format';
import { isConfigJson } from '../../../src/pages/clickstream/configuration/ImportExportTab';
import { groupSwitches } from '../../../src/pages/clickstream/configuration/SwitchesTab';
import { prettyJson } from '../../../src/pages/clickstream/scheduler/AuditTab';
import { jobMenu, scheduleText } from '../../../src/pages/clickstream/scheduler/job-actions';
import { eventAt, sessionLength } from '../../../src/pages/clickstream/sessions/replay/ReplayPlayer';
import { copy } from '../../mocks/clickstream';

vi.mock('@duncit/table', () => import('../../mocks/table'));

const t = (key: string, options?: { vars?: Record<string, string | number> }) => copy(key, options?.vars);

describe('Clickstream formatting', () => {
  it('writes a 0–1 share as a percentage, and nothing as a dash', () => {
    expect(asShare(0.256)).toBe('25.6%');
    expect(asShare(null)).toBe('—');
  });

  it('reads the server’s error code off an Apollo error', () => {
    expect(errorCode(new CombinedGraphQLErrors({ errors: [{ message: 'x', extensions: { code: 'CONFLICT' } }] }))).toBe('CONFLICT');
    expect(errorCode(new Error('plain'))).toBeUndefined();
  });

  it('stamps a download with a filename-safe time', () => {
    expect(fileStamp(new Date('2026-12-02T10:11:12.000Z'))).toBe('2026-12-02T10-11-12');
  });

  it('names the CRM app’s platforms as well as the member apps’, and an unknown one as itself', () => {
    expect(platformLabel('crm_ios', t)).toBe(copy('analytics.clickstream.platform.crmIos'));
    expect(platformLabel('android', t)).toBe(copy('analytics.product.platform.android'));
    expect(platformLabel('smart_tv', t)).toBe('smart_tv');
  });
});

describe('global activity', () => {
  it('adds each category up across the period, busiest first', () => {
    expect(
      categoryTotals([
        { by_category: [{ key: 'INTERACTION', count: 3 }, { key: 'SCROLL', count: 1 }] },
        { by_category: [{ key: 'SCROLL', count: 5 }] },
      ])
    ).toEqual([
      { key: 'SCROLL', count: 6 },
      { key: 'INTERACTION', count: 3 },
    ]);
  });
});

describe('switch groups', () => {
  const sw = (key: string, group: string) => ({ key, group, enabled: true, default_enabled: true, sensitive: false, collection: true, source: 'default' });

  it('files switches under the known groups, and anything new under Other', () => {
    const groups = groupSwitches([sw('heatmaps', 'COLLECTION'), sw('android', 'PLATFORM'), sw('brand_new', 'FUTURE')]);
    expect(groups.find((group) => group.key === 'COLLECTION')?.switches.map((one) => one.key)).toEqual(['heatmaps']);
    expect(groups.at(-1)).toMatchObject({ key: 'OTHER', switches: [{ key: 'brand_new' }] });
    expect(groupSwitches([sw('heatmaps', 'COLLECTION')]).some((group) => group.key === 'OTHER')).toBe(false);
  });
});

describe('configuration files and audit entries', () => {
  it('takes only a JSON object as a configuration file', () => {
    expect(isConfigJson('{"switches":{}}')).toBe(true);
    expect(isConfigJson('[1,2]')).toBe(false);
    expect(isConfigJson('null')).toBe(false);
    expect(isConfigJson('{broken')).toBe(false);
  });

  it('pretty-prints JSON and leaves anything else as it is', () => {
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('not json')).toBe('not json');
    expect(prettyJson(null)).toBe('');
  });
});

describe('scheduler jobs', () => {
  const job = (over: Record<string, unknown> = {}) =>
    ({
      key: 'cleanup',
      label: 'Retention cleanup',
      enabled: true,
      paused: false,
      running: false,
      timezone: 'Asia/Kolkata',
      schedule: { kind: 'DAILY', every_minutes: 0, minute: 0, time_of_day: '03:00', weekday: 0, day_of_month: 1, cron: '' },
      ...over,
    }) as never;

  it('says a schedule in words, in its time zone', () => {
    expect(scheduleText(job(), t)).toBe(copy('analytics.clickstream.jobs.textDaily', { time: '03:00', zone: 'Asia/Kolkata' }));
    expect(scheduleText(job({ schedule: { kind: 'CRON', cron: '0 3 * * *' } }), t)).toBe(copy('analytics.clickstream.jobs.textCron', { cron: '0 3 * * *', zone: 'Asia/Kolkata' }));
  });

  it('offers resume for a paused job and enable for a disabled one, and never runs one twice', () => {
    const act = vi.fn();
    const active = jobMenu(job(), t, act).map((item) => [item.key, Boolean(item.disabled)]);
    expect(active).toEqual([
      ['EDIT', false],
      ['PAUSE', false],
      ['DISABLE', false],
      ['RUN', false],
      ['DRY_RUN', false],
    ]);
    const keys = jobMenu(job({ paused: true, enabled: false }), t, act).map((item) => item.key);
    expect(keys).toEqual(['EDIT', 'RESUME', 'ENABLE', 'RUN', 'DRY_RUN']);
    const running = jobMenu(job({ running: true }), t, act);
    expect(running.find((item) => item.key === 'RUN')?.disabled).toBe(true);
    running[0].onClick();
    expect(act).toHaveBeenCalledWith(expect.objectContaining({ key: 'cleanup' }), 'EDIT');
  });
});

describe('the replay timeline', () => {
  it('takes the session length from the server, or from its start and end', () => {
    expect(sessionLength({ duration_ms: 5000, started_at: '', ended_at: '' })).toBe(5000);
    expect(sessionLength({ duration_ms: 0, started_at: '2026-12-02T10:00:00.000Z', ended_at: '2026-12-02T10:00:07.000Z' })).toBe(7000);
  });

  it('finds the last event at or before a moment', () => {
    const events = [{ id: 'a' }, { id: 'b' }, { id: 'c' }] as never[];
    expect(eventAt(events, [0, 1000, 5000], 2000)).toEqual({ id: 'b' });
    expect(eventAt(events, [100, 1000, 5000], 50)).toBeNull();
  });
});
