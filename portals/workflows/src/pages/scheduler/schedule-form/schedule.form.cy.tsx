import { describe, expect, it } from 'vitest';
import type { Schedule } from '../../../lib/types';
import { buildScheduleSchema, scheduleInput, scheduleValues } from './schedule.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildScheduleSchema(t as never);

const schedule = {
  id: 's1',
  workflow_id: 'w1',
  name: 'Monday plan',
  cron: '30 9 * * 1',
  timezone: 'Asia/Kolkata',
  enabled: true,
  inputs_json: '{"count":7}',
  starts_at: '2026-12-01T00:00:00.000Z',
  ends_at: null,
  max_runs: 4,
} as Schedule;

const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...scheduleValues(null, 'w1'), ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('a schedule', () => {
  it('goes through the form and back unchanged', () => {
    const values = scheduleValues(schedule, '');
    expect(values).toMatchObject({ repeat: 'WEEKLY', time: '09:30', weekday: '1', workflow_id: 'w1' });
    expect(scheduleInput(values)).toEqual({ workflow_id: 'w1', name: 'Monday plan', cron: '30 9 * * 1', timezone: 'Asia/Kolkata', enabled: true, inputs_json: '{"count":7}', starts_at: '2026-12-01T00:00:00.000Z', ends_at: null, max_runs: 4 });
  });

  it('starts as every day at nine, in the app’s time zone, with nothing given', () => {
    expect(issues({})).toEqual([]);
    expect(scheduleInput(scheduleValues(null, 'w1'))).toMatchObject({ workflow_id: 'w1', cron: '0 9 * * *', timezone: null, inputs_json: '{}', max_runs: 0, enabled: true });
    expect(scheduleValues({ ...schedule, inputs_json: '{}', ends_at: '2026-12-05T00:00:00.000Z' }, '').inputs_json).toBe('');
  });

  it('needs a workflow and five cron fields', () => {
    expect(issues({ workflow_id: '' })).toEqual(['workflow_id: workflows.schedule.chooseWorkflow']);
    expect(issues({ repeat: 'CRON', cron: '0 9 * *' })).toEqual(['cron: workflows.schedule.cronFormat']);
    expect(issues({ repeat: 'CRON', cron: '0 9 * * 1-5' })).toEqual([]);
  });

  it('holds its numbers to their bounds', () => {
    expect(issues({ hours: 24 })).toEqual(['hours: workflows.settings.range:{"min":1,"max":23}']);
    expect(issues({ monthday: 32 })).toEqual(['monthday: workflows.settings.range:{"min":1,"max":31}']);
    expect(issues({ max_runs: -1 })).toEqual(['max_runs: workflows.settings.range:{"min":0,"max":100000}']);
    expect(issues({ max_runs: 1.5 })).toEqual(['max_runs: workflows.settings.whole']);
  });

  it('takes inputs only as an object, and an end only after the start', () => {
    expect(issues({ inputs_json: '[1]' })).toEqual(['inputs_json: workflows.step.badJson']);
    expect(issues({ inputs_json: 'x' })).toEqual(['inputs_json: workflows.step.badJson']);
    expect(issues({ starts_at: new Date(2), ends_at: new Date(1) })).toEqual(['ends_at: workflows.schedule.endsBeforeStart']);
    expect(issues({ starts_at: new Date(1), ends_at: new Date(2) })).toEqual([]);
  });
});
