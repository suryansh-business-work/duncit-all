import { fnv1a, inSample } from '../../ingest/sampling';
// The apps' copy (`@duncit/user-core`). The server imports no @duncit package at run time, so the
// parity check reads the source file by path — ts-jest transforms it like any other .ts file.
import * as client from '../../../../../../../../packages/user-core/src/analytics/clickstream/sampling';

const TWO_TO_32 = 2 ** 32;

describe('fnv1a', () => {
  it.each([
    ['', 0x811c9dc5],
    ['a', 0xe40c292c],
    ['foobar', 0xbf9cf968],
  ])('gives the published FNV-1a 32-bit value for %j', (text, expected) => {
    expect(fnv1a(text)).toBe(expected);
  });

  it('is an unsigned 32-bit integer and the same on every call', () => {
    const value = fnv1a('session-4f1c-a9');
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(TWO_TO_32);
    expect(fnv1a('session-4f1c-a9')).toBe(value);
    expect(fnv1a('session-4f1c-aa')).not.toBe(value);
  });
});

describe('inSample', () => {
  it('keeps every session at rate 1 or more and none at 0 or less', () => {
    for (const id of ['a', 'foobar', 's-1', '']) {
      expect(inSample(id, 1)).toBe(true);
      expect(inSample(id, 1.5)).toBe(true);
      expect(inSample(id, 0)).toBe(false);
      expect(inSample(id, -0.1)).toBe(false);
    }
  });

  it('puts a session in when its hash, as a share of 2^32, is below the rate', () => {
    // fnv1a('a') / 2^32 ≈ 0.89081, fnv1a('foobar') / 2^32 ≈ 0.74849
    expect(inSample('a', 0.89)).toBe(false);
    expect(inSample('a', 0.8909)).toBe(true);
    expect(inSample('foobar', 0.748)).toBe(false);
    expect(inSample('foobar', 0.749)).toBe(true);
  });

  it('never drops a session when the rate goes up (a session is wholly in or out)', () => {
    const ids = Array.from({ length: 200 }, (_, index) => `session-${index}`);
    const rates = [0.05, 0.25, 0.5, 0.75, 0.95];
    for (const id of ids) {
      const answers = rates.map((rate) => inSample(id, rate));
      const firstIn = answers.indexOf(true);
      if (firstIn >= 0) expect(answers.slice(firstIn).every(Boolean)).toBe(true);
    }
  });
});

describe('server and app sampling agree', () => {
  const ids = ['', 'a', 'foobar', 'b1a7c0de-3f2e-4c1a-9d8e-7f6a5b4c3d2e', 'web:1733130000000:x9', 'ünïcødé-会话', ...Array.from({ length: 50 }, (_, i) => `s-${i * 7919}`)];

  it('hashes every id to the same number', () => {
    expect(ids.map((id) => client.fnv1a(id))).toEqual(ids.map((id) => fnv1a(id)));
  });

  it.each([0, 0.1, 0.33, 0.5, 0.9, 1])('makes the same in/out decision at rate %s', (rate) => {
    expect(ids.map((id) => client.inSample(id, rate))).toEqual(ids.map((id) => inSample(id, rate)));
  });
});
