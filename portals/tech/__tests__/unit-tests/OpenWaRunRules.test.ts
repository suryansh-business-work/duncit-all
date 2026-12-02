/**
 * Tech › OpenWA › Run a capability, the rules under the form: how a capability's input shape becomes the
 * arguments to fill in, and the server's ceilings on the arguments and the reason.
 */
import { describe, expect, it } from 'vitest';
import { exampleInput, makeRunCapabilitySchema } from '../../src/pages/openwa/run/run-capability.types';

describe('the prefilled arguments and the rules', () => {
  const t = (key: string) => key;

  it('fills each required field with its example, default, first choice or an empty value of its type', () => {
    const schema = {
      type: 'object',
      required: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'missing'],
      properties: {
        a: { type: 'string', examples: ['x'] },
        b: { type: 'number', default: 5 },
        c: { type: 'string', enum: ['one', 'two'] },
        d: { type: ['integer', 'null'] },
        e: { type: 'boolean' },
        f: { type: 'array' },
        g: { type: 'object', required: ['inner'], properties: { inner: { type: 'number' } } },
        h: { type: 'null' },
        i: {},
        j: { type: 'object' },
        k: { type: 'string', examples: [] },
      },
    };
    expect(JSON.parse(exampleInput(JSON.stringify(schema)))).toEqual({ a: 'x', b: 5, c: 'one', d: 0, e: false, f: [], g: { inner: 0 }, h: '', i: '', j: {}, k: '', missing: '' });
  });

  it('starts from an empty object when there is no shape or it cannot be read', () => {
    expect(exampleInput(null)).toBe('{}');
    expect(exampleInput(undefined)).toBe('{}');
    expect(exampleInput('{not json')).toBe('{}');
  });

  it('keeps the arguments and the reason within the server’s ceilings', () => {
    const schema = makeRunCapabilitySchema(t, () => false);
    expect(schema.safeParse({ capability: 'x', input_json: '{}', reason: '' }).success).toBe(true);
    const long = schema.safeParse({ capability: 'x', input_json: ' '.repeat(20_001), reason: 'r'.repeat(501) });
    expect(long.success).toBe(false);
    expect(long.error?.issues.map((issue) => issue.path[0]).sort()).toEqual(['input_json', 'reason']);
  });
});
