import { describe, expect, it } from 'vitest';
import type { Workflow } from '../../../lib/types';
import { buildDetailsSchema, detailsInput, detailsValues, DETAILS_LIMITS } from './details.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildDetailsSchema(t as never);

const workflow = { name: 'Weekly plan', description: '', tags: ['social', 'weekly'], approval_mode: 'RISKY', concurrency: 'SKIP', max_minutes: 30, notify_on_failure: true } as unknown as Workflow;

const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...detailsValues(workflow), ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('a workflow’s details', () => {
  it('go through the form and back, tags one a line', () => {
    expect(issues({})).toEqual([]);
    expect(detailsValues(workflow).tags).toBe('social\nweekly');
    expect(detailsInput({ ...detailsValues(workflow), tags: ' social \n\nleads' }).tags).toEqual(['social', 'leads']);
  });

  it('hold the name to the server’s length', () => {
    expect(issues({ name: ' a ' })).toEqual(['name: workflows.create.nameShort:{"min":2}']);
    expect(issues({ name: 'x'.repeat(DETAILS_LIMITS.nameMax + 1) })).toEqual(['name: workflows.create.nameLong:{"max":80}']);
    expect(issues({ name: 'x'.repeat(DETAILS_LIMITS.nameMax) })).toEqual([]);
  });

  it('hold the description and the working time to their bounds', () => {
    expect(issues({ description: 'x'.repeat(601) })).toEqual(['description: workflows.create.descriptionLong:{"max":600}']);
    expect(issues({ max_minutes: 0 })).toEqual(['max_minutes: workflows.details.minutesRange']);
    expect(issues({ max_minutes: 121 })).toEqual(['max_minutes: workflows.details.minutesRange']);
    expect(issues({ max_minutes: 1.5 })).toEqual(['max_minutes: workflows.details.minutesRange']);
    expect(issues({ max_minutes: '45' })).toEqual([]);
  });

  it('refuse a mode the server does not know', () => {
    expect(issues({ approval_mode: 'NEVER' })).toHaveLength(1);
    expect(issues({ concurrency: 'MANY' })).toHaveLength(1);
  });
});
