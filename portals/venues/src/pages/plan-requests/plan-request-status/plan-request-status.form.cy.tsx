import { describe, expect, it } from 'vitest';
import { buildPlanRequestStatusSchema, PLAN_REQUEST_NOTE_MAX } from './plan-request-status.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildPlanRequestStatusSchema(t as never);
const NOTE_MAX = 'venuePlanRequests.console.dialog.noteMax:{"max":1000}';
const issues = (values: Record<string, unknown>) => {
  const result = schema.safeParse({ status: 'NEW', note: '', ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('a plan request status change', () => {
  it('keeps the note the server keeps: up to 1000 characters', () => {
    expect(PLAN_REQUEST_NOTE_MAX).toBe(1000);
    expect(issues({ note: 'x'.repeat(1000) })).toEqual([]);
    expect(issues({ note: 'x'.repeat(1001) })).toEqual([NOTE_MAX]);
  });

  it('accepts every follow-up state and trims the note', () => {
    for (const status of ['NEW', 'CONTACTED', 'CONVERTED', 'NOT_INTERESTED']) expect(issues({ status })).toEqual([]);
    expect(schema.parse({ status: 'CONTACTED', note: '  Called at 5 pm  ' })).toEqual({ status: 'CONTACTED', note: 'Called at 5 pm' });
  });

  it('lets the note be cleared', () => {
    expect(schema.parse({ status: 'CONVERTED', note: '   ' })).toEqual({ status: 'CONVERTED', note: '' });
  });

  it('refuses a state the server does not know', () => {
    expect(issues({ status: 'WON' })).toHaveLength(1);
    expect(issues({ status: '' })).toHaveLength(1);
  });
});
