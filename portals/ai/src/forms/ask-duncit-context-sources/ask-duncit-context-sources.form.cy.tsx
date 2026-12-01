import { describe, expect, it } from 'vitest';
import { CONTEXT_SOURCE_KEYS } from '../../pages/ask-duncit/shared/accessTypes';
import { buildAskDuncitContextSourcesSchema } from './ask-duncit-context-sources.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildAskDuncitContextSourcesSchema(t as never);

const seeded = { ...Object.fromEntries(CONTEXT_SOURCE_KEYS.map((key) => [key, true])), likely_tool_count: 6, knowledge_passages: 4, max_context_chars: 14_000 };
const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...seeded, ...over });
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('the sources of the assistant’s context', () => {
  it('can each be switched off', () => {
    expect(issues({})).toEqual([]);
    for (const key of CONTEXT_SOURCE_KEYS) expect(issues({ [key]: false })).toEqual([]);
  });

  it('have no switch for the guardrails or the system prompt', () => {
    expect(CONTEXT_SOURCE_KEYS).not.toEqual(expect.arrayContaining(['guardrails']));
    expect(CONTEXT_SOURCE_KEYS).not.toEqual(expect.arrayContaining(['system_prompt']));
  });

  it('hold their sizes to the server’s bounds', () => {
    expect(issues({ likely_tool_count: 13 })).toEqual(['likely_tool_count: ai.askDuncit.validation.max:{"max":12}']);
    expect(issues({ knowledge_passages: -1 })).toEqual(['knowledge_passages: ai.askDuncit.validation.min:{"min":0}']);
    expect(issues({ max_context_chars: 1999 })).toEqual(['max_context_chars: ai.askDuncit.validation.min:{"min":2000}']);
    expect(issues({ max_context_chars: 2000.5 })).toEqual(['max_context_chars: ai.askDuncit.validation.whole']);
  });
});
