import { describe, expect, it } from 'vitest';
import { buildPauseChatSchema, pauseChatDefaults } from './pause-chat.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildPauseChatSchema(t as never);
const HOURS = 'agents.whatsappBots.pause.hoursInvalid:{"min":1,"max":168}';
const issues = (values: Record<string, unknown>) => {
  const result = schema.safeParse({ ...pauseChatDefaults, ...values });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('a chat pause', () => {
  it('starts at the builder’s default hours with no reason', () => {
    expect(pauseChatDefaults).toEqual({ hours: 4, reason: '' });
    expect(issues({})).toEqual([]);
  });

  it('lasts whole hours from 1 to 168, typed as text or as a number', () => {
    expect(schema.parse({ hours: '24', reason: '' }).hours).toBe(24);
    expect(issues({ hours: 1 })).toEqual([]);
    expect(issues({ hours: 168 })).toEqual([]);
    expect(issues({ hours: 0 })).toEqual([HOURS]);
    expect(issues({ hours: 169 })).toEqual([HOURS]);
    expect(issues({ hours: 2.5 })).toEqual([HOURS]);
    expect(issues({ hours: 'soon' })).toEqual([HOURS]);
  });

  it('keeps a reason of up to 200 characters, trimmed', () => {
    expect(schema.parse({ hours: 4, reason: '  Calling back  ' }).reason).toBe('Calling back');
    expect(issues({ reason: 'x'.repeat(200) })).toEqual([]);
    expect(issues({ reason: 'x'.repeat(201) })).toEqual(['agents.whatsappBots.pause.reasonMax:{"max":200}']);
  });
});
