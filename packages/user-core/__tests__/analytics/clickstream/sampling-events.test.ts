import { describe, expect, it } from 'vitest';
import { CLICKSTREAM_EVENTS, CLICKSTREAM_SCHEMA_VERSION, LEGACY_EVENTS } from '../../../src/analytics/clickstream/events';
import { fnv1a, inSample } from '../../../src/analytics/clickstream/sampling';

describe('fnv1a', () => {
  it('matches the published FNV-1a 32-bit vectors', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });
});

describe('inSample', () => {
  it('takes every session at rate 1 and none at rate 0, whatever the id', () => {
    expect(inSample('anything', 1)).toBe(true);
    expect(inSample('anything', 1.5)).toBe(true);
    expect(inSample('anything', 0)).toBe(false);
    expect(inSample('anything', -1)).toBe(false);
  });

  it('decides the same way every time for one session', () => {
    const answers = Array.from({ length: 5 }, () => inSample('session-42', 0.5));
    expect(new Set(answers).size).toBe(1);
  });

  it('keeps roughly the asked share of many sessions', () => {
    const ids = Array.from({ length: 4_000 }, (_unused, index) => `session-${index}`);
    const kept = ids.filter((id) => inSample(id, 0.25)).length / ids.length;
    expect(kept).toBeGreaterThan(0.2);
    expect(kept).toBeLessThan(0.3);
  });
});

describe('the event names', () => {
  it('are snake_case, unique, and include every legacy name', () => {
    const names = Object.values(CLICKSTREAM_EVENTS);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z0-9_]{1,63}$/);
    for (const legacy of LEGACY_EVENTS) expect(names).toContain(legacy);
    expect(CLICKSTREAM_SCHEMA_VERSION).toBe(1);
  });
});
