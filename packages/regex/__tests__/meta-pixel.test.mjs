import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import { META_PIXEL_ID } from '../regex.mjs';

const cjs = createRequire(import.meta.url)('../regex.cjs');

describe('META_PIXEL_ID', () => {
  it('takes the digits Events Manager shows', () => {
    expect(META_PIXEL_ID.test('123456789012345')).toBe(true);
    expect(cjs.META_PIXEL_ID.source).toBe(META_PIXEL_ID.source);
  });

  it.each(['', '1234567', '123456789012345678901', 'G-ABC123456', '12345 6789', '123456789\n'])('refuses %j', (value) => {
    expect(META_PIXEL_ID.test(value)).toBe(false);
  });
});
