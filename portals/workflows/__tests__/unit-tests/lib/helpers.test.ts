import { describe, expect, it } from 'vitest';
import { createDuncitTheme } from '@duncit/theme';
import { errorMessage, formatCount, formatDuration, formatRate, linesOf, parseObject, prettyJson } from '../../../src/lib/format';
import { groupColor, isDiamond, KIND_LOOKS, lookOf } from '../../../src/lib/kinds';
import { appConfig } from '../../../src/config/app-config';
import { optionsFrom } from '../../../src/lib/labels';
import { fillDays } from '../../../src/pages/dashboard/days';
import { figuresOf } from '../../../src/pages/run/figures';
import { momentsOf, stepsAt } from '../../../src/pages/run/replay';
import { isActive, pollFor } from '../../../src/pages/run/useRun';
import { cronOf, DEFAULT_WHEN, whenOf, whenText } from '../../../src/pages/scheduler/cron';
import { stepSchema } from '../../../src/pages/builder/step/schema';
import { catalog, field, run, step, STEPS } from '../../mocks/fixtures';

const t = ((key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key)) as never;

describe('values', () => {
  it('a time is written in the unit it reads best in', () => {
    expect(formatDuration(1500, t)).toBe('workflows.common.seconds:{"n":"1.5"}');
    expect(formatDuration(42_000, t)).toBe('workflows.common.seconds:{"n":"42"}');
    expect(formatDuration(125_000, t)).toBe('workflows.common.minutes:{"m":2,"s":5}');
    expect(formatDuration(7_500_000, t)).toBe('workflows.common.hours:{"h":2,"m":5}');
  });

  it('what was not measured is said so, not drawn as zero', () => {
    expect(formatDuration(null, t)).toBe('workflows.common.notMeasured');
    expect(formatRate(null, t)).toBe('workflows.common.notMeasured');
    expect(formatRate(0, t)).toBe('workflows.common.percent:{"n":0}');
    expect(formatCount(1234, 'en-IN')).toBe('1,234');
  });

  it('data is read without failing on what is not data', () => {
    expect(parseObject('[1]')).toEqual({});
    expect(parseObject('nope')).toEqual({});
    expect(prettyJson('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyJson('"text"')).toBe('text');
    expect(prettyJson('null')).toBe('');
    expect(prettyJson('{"cut')).toBe('{"cut');
    expect(linesOf(' a \n\nb')).toEqual(['a', 'b']);
  });

  it('a refusal is the server’s words, or ours when it has none', () => {
    expect(errorMessage(new Error('Refused'), 'fallback')).toBe('Refused');
    expect(errorMessage(null, 'fallback')).toBeTruthy();
  });

  it('a filter offers every value in the reader’s words', () => {
    expect(optionsFrom({ A: 'key.a' }, (key) => `t:${key}`)).toEqual([{ value: 'A', label: 't:key.a' }]);
  });
});

describe('the kinds of steps', () => {
  it('every kind the server offers has a look', () => {
    for (const { kind } of catalog.kinds) expect(KIND_LOOKS[kind], kind).toBeDefined();
    expect(lookOf('from-the-future')).toBe(KIND_LOOKS.note);
    expect(isDiamond('ai_decision')).toBe(true);
    expect(isDiamond('tool')).toBe(false);
  });

  it.each(['light', 'dark'] as const)('each group has its own colour in %s', (mode) => {
    const theme = createDuncitTheme(mode, appConfig.accent);
    const colors = ['START', 'DUNCIT', 'AI', 'LOGIC', 'DATA', 'PEOPLE', 'CHECKS'].map((group) => groupColor(theme, group));
    expect(new Set(colors).size).toBe(colors.length);
  });
});

describe('cron', () => {
  it.each([
    ['0 */6 * * *', { repeat: 'HOURS', hours: 6 }],
    ['5 9 * * *', { repeat: 'DAILY', time: '09:05' }],
    ['30 18 * * 0', { repeat: 'WEEKLY', time: '18:30', weekday: '0' }],
    ['0 7 15 * *', { repeat: 'MONTHLY', time: '07:00', monthday: 15 }],
  ])('%s goes to the choices it stands for and back', (cron, when) => {
    expect(whenOf(cron)).toMatchObject(when);
    expect(cronOf(whenOf(cron))).toBe(cron);
  });

  it.each(['0 9 * * 1-5', '*/15 * * * *', '0 9 1 1 *', '0 9 1 * 1', '0 9 * *', '0 */30 * * *', '61 9 * * *', '0 9 * * 8'])('%s stays cron', (cron) => {
    expect(whenOf(cron).repeat).toBe('CRON');
    expect(cronOf(whenOf(cron))).toBe(cron);
  });

  it('is read out in words', () => {
    expect(whenText('0 */6 * * *', t)).toBe('workflows.schedule.everyHours, 6');
    expect(whenText('30 9 * * 1', t)).toBe('workflows.schedule.weekly, workflows.schedule.monday, 09:30');
    expect(whenText('0 7 15 * *', t)).toBe('workflows.schedule.monthly, 15, 07:00');
    expect(whenText('0 9 * * *', t)).toBe('workflows.schedule.daily, 09:00');
    expect(whenText('0 9 * * 1-5', t)).toBe('0 9 * * 1-5');
    expect(cronOf({ ...DEFAULT_WHEN, repeat: 'CRON', cron: ' 0  9 * * 1-5 ' })).toBe('0 9 * * 1-5');
  });
});

describe('a step’s settings', () => {
  const messages = (fields: Parameters<typeof stepSchema>[0], values: Record<string, unknown>) => {
    const result = stepSchema(fields, t).safeParse(values);
    return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  };

  it('ask for what is required, whatever its type', () => {
    const fields = [field('prompt', { required: true }), field('rules', { required: true, type: 'RULES' })];
    expect(messages(fields, { prompt: ' ', rules: [] })).toEqual(['prompt: workflows.step.required', 'rules: workflows.step.required']);
    expect(messages(fields, { prompt: 'x', rules: [{}] })).toEqual([]);
    expect(messages([field('note')], {})).toEqual([]);
  });

  it('hold a number to the server’s bounds', () => {
    const fields = [field('retries', { type: 'NUMBER', min: 0, max: 5 })];
    expect(messages(fields, { retries: 'x' })).toEqual(['retries: workflows.step.number']);
    expect(messages(fields, { retries: -1 })).toEqual(['retries: workflows.step.min:{"min":0}']);
    expect(messages(fields, { retries: 6 })).toEqual(['retries: workflows.step.max:{"max":5}']);
    expect(messages(fields, { retries: 5 })).toEqual([]);
    expect(messages([field('any', { type: 'NUMBER' })], { any: 99 })).toEqual([]);
  });
});

describe('a run', () => {
  it('is read closely while it works, now and then while it rests, not once it ended', () => {
    expect([pollFor('RUNNING'), pollFor('QUEUED'), pollFor('WAITING'), pollFor('PAUSED'), pollFor('FAILED'), pollFor(undefined)]).toEqual([1200, 1200, 5000, 5000, 0, 0]);
    expect([isActive('WAITING'), isActive('STOPPED')]).toEqual([true, false]);
  });

  it('adds up its steps while the server has not yet', () => {
    const steps = [...STEPS, step({ id: 'a1', parent_key: 'plan', tool: 'x', changed: true, status: 'SUCCEEDED', tokens_used: 0 }), step({ id: 'ag', node_id: 'agent', kind: 'ai_agent', changed: true, status: 'RUNNING', tokens_used: 0 })];
    expect(figuresOf(run({ steps, tokens_used: 0, changes: 0, tool_calls: 0 }))).toEqual({ done: 3, total: 4, changes: 1, calls: 1, tokens: 240 });
    expect(figuresOf(run({ steps: [], tokens_used: 9, changes: 4, tool_calls: 2 }))).toMatchObject({ done: 0, changes: 4, calls: 2, tokens: 9 });
  });

  it('is played again moment by moment', () => {
    const moments = momentsOf(STEPS);
    expect(moments.map((moment) => `${moment.stepId}${moment.ended ? ' ends' : ''}`)).toEqual(['st-start', 'st-start ends', 'st-plan', 'st-plan ends', 'st-pick', 'st-pick ends']);
    expect(stepsAt(STEPS, moments, 0)).toEqual([]);
    expect(stepsAt(STEPS, moments, 3).map((one) => `${one.node_id} ${one.status} ${one.exit}`)).toEqual(['start SUCCEEDED next', 'plan RUNNING ']);
    expect(stepsAt(STEPS, moments, 6)).toEqual(STEPS);
  });

  it('a step that took no time still starts before it ends, and one still going never ends', () => {
    const instant = step({ id: 'i', started_at: '2026-12-01T09:00:00.000Z', finished_at: '2026-12-01T09:00:00.000Z' });
    expect(momentsOf([instant]).map((moment) => moment.ended)).toEqual([false, true]);
    const going = step({ id: 'g', finished_at: null, status: 'RUNNING' });
    expect(momentsOf([going])).toHaveLength(1);
    expect(stepsAt([going], momentsOf([going]), 1)).toEqual([going]);
  });
});

describe('the days of the dashboard', () => {
  it('a day nothing ran on is drawn as nothing', () => {
    const known = { date: '2026-12-01', runs: 3, succeeded: 2, failed: 1, stopped: 0, no_output: 0, average_ms: 10 };
    const days = fillDays([known], 3, new Date('2026-12-01T12:00:00.000Z'), (date) => date.toISOString().slice(0, 10));
    expect(days.map((day) => `${day.date} ${day.runs}`)).toEqual(['2026-11-29 0', '2026-11-30 0', '2026-12-01 3']);
    expect(days[2]).toBe(known);
  });
});
