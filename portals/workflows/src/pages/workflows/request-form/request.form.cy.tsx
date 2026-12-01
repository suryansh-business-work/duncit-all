import { describe, expect, it } from 'vitest';
import { buildRequestSchema, REQUEST_LIMITS } from './request.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildRequestSchema(t as never);

const messageFor = (request: string) => {
  const result = schema.safeParse({ request });
  return result.success ? null : result.error.issues[0].message;
};

describe('a request to AI', () => {
  it('is long enough to say something', () => {
    expect(messageFor('   short   ')).toBe('workflows.create.aiShort:{"min":10}');
    expect(messageFor('Plan 7 posts')).toBeNull();
  });

  it('is no longer than the server takes', () => {
    expect(messageFor('x'.repeat(REQUEST_LIMITS.max))).toBeNull();
    expect(messageFor('x'.repeat(REQUEST_LIMITS.max + 1))).toBe('workflows.create.aiLong:{"max":6000}');
  });

  it('is sent without the blanks around it', () => {
    expect(schema.parse({ request: '  Plan 7 posts  ' }).request).toBe('Plan 7 posts');
  });
});
