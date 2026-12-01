import { describe, expect, it } from 'vitest';
import type { Guard } from '../../pages/ask-duncit/shared/accessTypes';
import { buildAskDuncitGuardSchema, guardInput, guardValues, splitLines } from './ask-duncit-guard.types';

const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = buildAskDuncitGuardSchema(t as never);

const guard: Guard = {
  strictness: 'STANDARD',
  block_escalation: false,
  flagged_content: 'FENCE',
  block_external_links: false,
  blocked_phrases: ['free tickets', 'discount hack'],
  auto_suspend: true,
  suspend_after: 5,
  suspend_window_minutes: 60,
  suspend_hours: 24,
};
const issues = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...guardValues(guard), ...over });
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('prompt-injection settings', () => {
  it('go through the form and back unchanged, phrases one per line', () => {
    expect(guardValues(guard).blocked_phrases).toBe('free tickets\ndiscount hack');
    expect(guardInput(guardValues(guard))).toEqual(guard);
    expect(issues({})).toEqual([]);
  });

  it('take each phrase once, trimmed, without blank lines', () => {
    expect(splitLines(' a b \n\na b\nc')).toEqual(['a b', 'c']);
    expect(guardInput({ ...guardValues(guard), blocked_phrases: '\n' }).blocked_phrases).toEqual([]);
  });

  it('refuse a phrase so short it would match everything, one too long and too many', () => {
    expect(issues({ blocked_phrases: 'ab' })).toEqual(['blocked_phrases: ai.askDuncit.validation.phraseLength']);
    expect(issues({ blocked_phrases: 'x'.repeat(121) })).toEqual(['blocked_phrases: ai.askDuncit.validation.phraseLength']);
    expect(issues({ blocked_phrases: Array.from({ length: 101 }, (_, i) => `phrase ${i}`).join('\n') })).toEqual(['blocked_phrases: ai.askDuncit.validation.phraseCount']);
  });

  it('hold the pause to the server’s bounds', () => {
    expect(issues({ suspend_after: 1 })).toEqual(['suspend_after: ai.askDuncit.validation.min:{"min":2}']);
    expect(issues({ suspend_window_minutes: 1441 })).toEqual(['suspend_window_minutes: ai.askDuncit.validation.max:{"max":1440}']);
    expect(issues({ suspend_hours: 2.5 })).toEqual(['suspend_hours: ai.askDuncit.validation.whole']);
    expect(issues({ suspend_after: '7' })).toEqual([]);
  });

  it('have no way to say “off”', () => {
    expect(issues({ strictness: 'OFF' })).toHaveLength(1);
    expect(issues({ flagged_content: 'ALLOW' })).toHaveLength(1);
  });
});
