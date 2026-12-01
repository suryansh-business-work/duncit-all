import { describe, expect, it } from 'vitest';
import type { Settings } from '../../../lib/types';
import { BLOCKED_MAX, buildSafetySchema, safetyInput, safetyValues } from './safety.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildSafetySchema(t as never);
const settings = { always_ask_categories: ['finance', 'users'], blocked_tools: ['finance_send_money'] } as Settings;

describe('the safety settings', () => {
  it('go through the form and back, tools one a line', () => {
    const values = safetyValues(settings);
    expect(values).toEqual({ always_ask_categories: ['finance', 'users'], blocked_tools: 'finance_send_money' });
    expect(safetyInput(values)).toEqual({ always_ask_categories: ['finance', 'users'], blocked_tools: ['finance_send_money'] });
    expect(schema.safeParse(values).success).toBe(true);
  });

  it('take each tool once, without blank lines', () => {
    expect(safetyInput({ always_ask_categories: [], blocked_tools: ' a \n\nb\na' }).blocked_tools).toEqual(['a', 'b']);
  });

  it('take no more tools than the server does', () => {
    const tools = (count: number) => Array.from({ length: count }, (_tool, index) => `tool_${index}`).join('\n');
    expect(schema.safeParse({ always_ask_categories: [], blocked_tools: tools(BLOCKED_MAX) }).success).toBe(true);
    const refused = schema.safeParse({ always_ask_categories: [], blocked_tools: tools(BLOCKED_MAX + 1) });
    expect(refused.success ? [] : refused.error.issues.map((issue) => issue.message)).toEqual(['workflows.step.max:{"max":500}']);
  });
});
