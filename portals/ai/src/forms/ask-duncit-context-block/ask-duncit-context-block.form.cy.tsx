import { describe, expect, it } from 'vitest';
import type { ContextBlock } from '../../pages/ask-duncit/shared/accessTypes';
import { askDuncitContextBlockDefaults, buildAskDuncitContextBlockSchema, contextBlockInput, contextBlockValues } from './ask-duncit-context-block.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildAskDuncitContextBlockSchema(t as never);
const ID = '65f0a1b2c3d4e5f601234567';

const written = { ...askDuncitContextBlockDefaults, title: 'Diwali fest', body: 'There is a Diwali fest this weekend.' };
const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...written, ...over });
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('custom context', () => {
  it('is for everyone, everywhere and always until narrowed', () => {
    expect(issues({})).toEqual([]);
    expect(contextBlockInput(written)).toMatchObject({ enabled: true, audience_roles: [], user_ids: [], surfaces: [], entity_types: [], starts_at: null, ends_at: null });
  });

  it('goes through the form and back unchanged', () => {
    const block: ContextBlock = { id: 'b', title: 'T t t', body: 'Long enough text', enabled: false, priority: 7, audience_roles: ['HOST'], user_ids: [ID], surfaces: ['NATIVE'], entity_types: ['POD'], starts_at: '2026-12-01T00:00:00.000Z', ends_at: '2026-12-31T00:00:00.000Z', used: 3, updated_at: null };
    const { id, used, updated_at, ...rest } = block;
    expect(contextBlockInput(contextBlockValues(block))).toEqual(rest);
    expect([id, used, updated_at]).toEqual(['b', 3, null]);
  });

  it('reads account ids from lines or commas, each once', () => {
    expect(contextBlockInput({ ...written, user_ids: ` ${ID}\n${ID}, ` }).user_ids).toEqual([ID]);
    expect(issues({ user_ids: 'aarav' })).toEqual(['user_ids: ai.askDuncit.validation.accountIds']);
  });

  it('needs a title and enough text, within the server’s limits', () => {
    expect(issues({ title: 'ab' })).toEqual(['title: ai.askDuncit.validation.contextTitle']);
    expect(issues({ body: 'too short' })).toEqual(['body: ai.askDuncit.validation.contextBody']);
    expect(issues({ body: 'x'.repeat(4001) })).toEqual(['body: ai.askDuncit.validation.contextBody']);
    expect(issues({ priority: 101 })).toEqual(['priority: ai.askDuncit.validation.max:{"max":100}']);
  });

  it('ends after it starts', () => {
    const starts_at = new Date('2026-12-02');
    expect(issues({ starts_at, ends_at: new Date('2026-12-01') })).toEqual(['ends_at: ai.askDuncit.validation.endAfterStart']);
    expect(issues({ starts_at, ends_at: starts_at })).toEqual(['ends_at: ai.askDuncit.validation.endAfterStart']);
    expect(issues({ starts_at, ends_at: null })).toEqual([]);
  });
});
