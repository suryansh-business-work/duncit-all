import { describe, expect, it } from 'vitest';
import { buildCreateSchema } from './create.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildCreateSchema(t as never);

const issues = (values: Record<string, unknown>) => {
  const result = schema.safeParse({ name: 'Weekly plan', description: '', ...values });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('a new workflow', () => {
  it('needs a name and nothing else', () => {
    expect(issues({})).toEqual([]);
    expect(issues({ name: '  ' })).toEqual(['name: workflows.create.nameShort:{"min":2}']);
  });

  it('holds both texts to the server’s length', () => {
    expect(issues({ name: 'x'.repeat(81) })).toEqual(['name: workflows.create.nameLong:{"max":80}']);
    expect(issues({ description: 'x'.repeat(601) })).toEqual(['description: workflows.create.descriptionLong:{"max":600}']);
  });
});
