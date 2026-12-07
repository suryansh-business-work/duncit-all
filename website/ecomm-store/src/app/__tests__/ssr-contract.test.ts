import { describe, expect, it } from 'vitest';

import { serializeForScript, serializeState } from '../ssr-contract';

const ESCAPED_LT = `${String.fromCodePoint(92)}u003c`;

describe('serializeForScript', () => {
  it('escapes every < so a value cannot close the inline script, and still parses back to the same value', () => {
    const value = { note: '</script><script>alert(1)</script>', url: 'https://duncit.com' };
    const out = serializeForScript(value);
    expect(out).not.toContain('<');
    expect(out.split(ESCAPED_LT)).toHaveLength(4);
    expect(JSON.parse(out)).toEqual(value);
  });

  it('serialises the Apollo state the same way', () => {
    const state = { apollo: { 'Product:1': { title: '<b>Kibble</b>' } } };
    const out = serializeState(state);
    expect(out).toBe(serializeForScript(state));
    expect(out).not.toContain('<');
    expect(JSON.parse(out)).toEqual(state);
  });
});
