import { describe, expect, it } from 'vitest';
import { podViewersDemos } from '../src/demos/utils/pod-viewers';

/** The "who viewed" naming demo the Tech portal's Package Documentation runs, with the shipped English copy. */

const [demo] = podViewersDemos;
type Mock = typeof demo.mock;
const run = (mock: Mock) => (demo.compute as (m: Mock) => Record<string, unknown>)(mock);

describe('pod-viewers demo', () => {
  it('names a person, then their @handle, then a deleted account, and the anonymous row "Anonymous (not signed in)"', () => {
    expect(run(demo.mock)).toEqual({ names: ['Meera Nair', '@arjun.r', 'Deleted account', 'Anonymous (not signed in)'] });
  });

  it('calls an anonymous row "Anonymous (not signed in)" even when it carries a name', () => {
    expect(run({ rows: [{ anonymous: true, name: 'Meera Nair', username: 'meera' }] })).toEqual({ names: ['Anonymous (not signed in)'] });
  });

  it('shows nothing for a pod nobody opened', () => {
    expect(run({ rows: [] })).toEqual({ names: [] });
  });
});
