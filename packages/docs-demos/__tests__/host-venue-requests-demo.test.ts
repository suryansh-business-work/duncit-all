import { describe, expect, it } from 'vitest';
import { hostVenueRequestDemos } from '../src/demos/utils/host-venue-requests';

/** The host venue-request demo the Tech portal's Package Documentation runs. */

const [demo] = hostVenueRequestDemos;
const run = (mock: Record<string, unknown>) => {
  const compute = demo.compute as (m: Record<string, unknown>) => Record<string, unknown>;
  return compute({ ...(demo.mock as Record<string, unknown>), ...mock });
};

describe('host venue request demo', () => {
  it('words a timed-out request and starts the next one from the last terms', () => {
    expect(run({})).toMatchObject({
      'Worded as': 'expired',
      'A new request starts from': { rate: 500, start_at: '2030-06-01T13:30:00.000Z' },
    });
  });

  it('words a counter apart from a rejection', () => {
    expect(run({ kind: 'COUNTERED' })['Worded as']).toBe('countered');
    expect(run({ kind: 'HOST_REJECTED' })['Worded as']).toBe('rejected');
  });
});
