import { describe, expect, it } from 'vitest';
import { fallbackT } from '@duncit/shell';
import { watchCopy } from '../../../src/pages/watch/watchCopy';

describe('watchCopy', () => {
  const copy = watchCopy(fallbackT);

  it('words the playlist progress with the numbers done and left', () => {
    expect(copy.progress({ done: 2, remaining: 3 })).toBe('2 done, 3 left');
    expect(copy.progress({ done: 0, remaining: 0 })).toBe('0 done, 0 left');
  });
});
