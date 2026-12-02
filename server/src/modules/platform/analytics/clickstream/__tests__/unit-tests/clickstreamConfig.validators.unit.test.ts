import { Types } from 'mongoose';
import { quotasSchema, ruleSchema, settingsPatchSchema, toggleSchema } from '../../config/clickstreamConfig.validators';

/**
 * The shapes a configuration change may take — one set of schemas for the
 * console, the MCP tools and an imported file.
 */

const NOW = new Date('2026-12-02T10:00:00Z');
const DAY = 24 * 3_600_000;
const PERSON = new Types.ObjectId().toHexString();
const iso = (offsetMs: number) => new Date(NOW.getTime() + offsetMs).toISOString();

const issuesOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  (result.error?.issues ?? []).map((issue) => ({ path: issue.path.join('.'), message: issue.message }));

const baseRule = { scope: 'GLOBAL', match: '*', features: { scroll: false }, reason: 'Testing a rule' };

beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
afterEach(() => jest.useRealTimers());

describe('ruleSchema — what match must look like per scope', () => {
  it.each([
    ['GLOBAL', '*'],
    ['PLATFORM', 'crm_android'],
    ['APP_VERSION', '>=1.87.0 <1.90'],
    ['USER', PERSON],
    ['SEGMENT', 'role:HOST'],
    ['SCREEN', 'Wa*'],
    ['COMPONENT', 'pay_btn'],
    ['EVENT', 'element_click'],
  ])('accepts a %s rule matching %s', (scope, match) => {
    expect(ruleSchema.safeParse({ ...baseRule, scope, match }).success).toBe(true);
  });

  it.each([
    ['GLOBAL', 'android', 'A global rule matches *'],
    ['PLATFORM', 'windows', 'Pick a platform from the list'],
    ['APP_VERSION', 'latest', 'Use a version like 1.87.1264, 1.87.* or >=1.87.0'],
    ['USER', 'priya', 'Pick a person'],
  ])('refuses a %s rule matching %s', (scope, match, message) => {
    expect(issuesOf(ruleSchema.safeParse({ ...baseRule, scope, match }))).toEqual([{ path: 'match', message }]);
  });

  it('fills the defaults and turns the dates into instants', () => {
    const parsed = ruleSchema.parse({ ...baseRule, starts_at: iso(DAY), expires_at: iso(2 * DAY) });
    expect(parsed).toMatchObject({ platform: '', enabled: true, sample_rate: null });
    expect(parsed.starts_at).toEqual(new Date(NOW.getTime() + DAY));
    expect(parsed.expires_at).toEqual(new Date(NOW.getTime() + 2 * DAY));
    expect(ruleSchema.parse(baseRule)).toMatchObject({ starts_at: null, expires_at: null });
  });

  it('refuses an unknown switch, an unknown field, a short reason and a rate above 1', () => {
    expect(issuesOf(ruleSchema.safeParse({ ...baseRule, features: { teleport: true } }))).toContainEqual({ path: 'features', message: 'Unknown switch' });
    expect(ruleSchema.safeParse({ ...baseRule, colour: 'red' }).success).toBe(false);
    expect(ruleSchema.safeParse({ ...baseRule, reason: 'no' }).success).toBe(false);
    expect(ruleSchema.safeParse({ ...baseRule, sample_rate: 1.01 }).success).toBe(false);
  });

  it('needs at least one switch or a sample rate', () => {
    expect(issuesOf(ruleSchema.safeParse({ ...baseRule, features: {} }))).toEqual([{ path: 'features', message: 'Set at least one switch or a sample rate' }]);
    expect(ruleSchema.safeParse({ ...baseRule, features: {}, sample_rate: 0 }).success).toBe(true);
  });

  it('needs the end strictly after the start', () => {
    const message = 'The end must be after the start';
    expect(issuesOf(ruleSchema.safeParse({ ...baseRule, starts_at: iso(DAY), expires_at: iso(DAY) }))).toEqual([{ path: 'expires_at', message }]);
    expect(issuesOf(ruleSchema.safeParse({ ...baseRule, starts_at: iso(2 * DAY), expires_at: iso(DAY) }))).toEqual([{ path: 'expires_at', message }]);
  });
});

describe('ruleSchema — capture for one person ends within 30 days', () => {
  const capture = { ...baseRule, scope: 'USER', match: PERSON, features: { session_replay: true } };
  const message = 'Capture for one person must end within 30 days';

  it('refuses capture with no end, or an end after 30 days', () => {
    expect(issuesOf(ruleSchema.safeParse(capture))).toEqual([{ path: 'expires_at', message }]);
    expect(issuesOf(ruleSchema.safeParse({ ...capture, expires_at: iso(30 * DAY + 1000) }))).toEqual([{ path: 'expires_at', message }]);
  });

  it('accepts an end at exactly 30 days, counted from a scheduled start when there is one', () => {
    expect(ruleSchema.safeParse({ ...capture, expires_at: iso(30 * DAY) }).success).toBe(true);
    expect(ruleSchema.safeParse({ ...capture, starts_at: iso(10 * DAY), expires_at: iso(39 * DAY) }).success).toBe(true);
    expect(ruleSchema.safeParse({ ...capture, starts_at: iso(10 * DAY), expires_at: iso(41 * DAY) }).success).toBe(false);
  });

  it.each(['ui_snapshots', 'ui_state_delta', 'screen_recording'])('applies to %s as well', (key) => {
    expect(ruleSchema.safeParse({ ...capture, features: { [key]: true } }).success).toBe(false);
  });

  it('leaves a person rule that captures nothing, or turns capture off, open-ended', () => {
    expect(ruleSchema.safeParse({ ...capture, features: { scroll: true } }).success).toBe(true);
    expect(ruleSchema.safeParse({ ...capture, features: { session_replay: false } }).success).toBe(true);
  });
});

describe('quotasSchema / settingsPatchSchema / toggleSchema', () => {
  it('needs the warning level below the critical level when both are given', () => {
    expect(issuesOf(quotasSchema.safeParse({ warning_pct: 80, critical_pct: 70 }))).toEqual([
      { path: 'warning_pct', message: 'The warning level must be below the critical level' },
    ]);
    expect(quotasSchema.safeParse({ warning_pct: 80, critical_pct: 80 }).success).toBe(false);
    expect(quotasSchema.safeParse({ warning_pct: 75, critical_pct: 90 }).success).toBe(true);
    expect(quotasSchema.safeParse({ warning_pct: 95 }).success).toBe(true);
  });

  it('keeps retention between 1 and 1095 days, for known data types only', () => {
    const patch = (retention: Record<string, number>) => settingsPatchSchema.safeParse({ retention, reason: 'Retention change' });
    expect(patch({ raw_clickstream: 1 }).success).toBe(true);
    expect(patch({ raw_clickstream: 1_095 }).success).toBe(true);
    expect(patch({ raw_clickstream: 0 }).success).toBe(false);
    expect(patch({ raw_clickstream: 1_096 }).success).toBe(false);
    expect(patch({ forever: 30 }).success).toBe(false);
  });

  it('bounds the limits and refuses unknown ones', () => {
    const patch = (limits: Record<string, number>) => settingsPatchSchema.safeParse({ limits, reason: 'Limits change' });
    expect(patch({ batch_size: 50, sample_rate: 0 }).success).toBe(true);
    expect(patch({ batch_size: 51 }).success).toBe(false);
    expect(patch({ sample_rate: 1.1 }).success).toBe(false);
    expect(patch({ warp: 1 }).success).toBe(false);
  });

  it('refuses a toggle of a switch that does not exist', () => {
    expect(toggleSchema.safeParse({ key: 'scroll', enabled: false, reason: 'Turning it off' }).success).toBe(true);
    expect(toggleSchema.safeParse({ key: 'teleport', enabled: true, reason: 'Turning it on' }).success).toBe(false);
  });
});
