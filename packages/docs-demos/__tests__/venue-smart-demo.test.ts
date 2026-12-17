import { describe, expect, it } from 'vitest';
import venueSmart from '../src/demos/venue-smart';

/** The Venue Smart demos the Tech portal's Package Documentation runs. */

const demo = (id: string) => {
  const found = venueSmart.demos.find((d) => d.id === id);
  if (!found?.compute) throw new Error(`no computed demo ${id}`);
  return { mock: found.mock as Record<string, unknown>, compute: found.compute };
};

describe('venue-smart demos', () => {
  it('registers under the package folder name', () => {
    expect(venueSmart.slug).toBe('venue-smart');
    expect(venueSmart.demos.map((d) => d.id)).toEqual(['paths', 'errors']);
  });

  it('paths gives every list its route and puts one table or camera under its list', () => {
    const { mock, compute } = demo('paths');
    expect(compute(mock)).toEqual({
      Paths: [
        '/venues/smart/tables',
        '/venues/smart/tables/676e1f0a9c3b2a0012ab34cd',
        '/venues/smart/devices',
        '/venues/smart/cameras',
        '/venues/smart/cameras/Patio%202',
      ],
    });
  });

  it('errors marks only FEATURE_DISABLED as switched off and gives a network failure no code', () => {
    const { mock, compute } = demo('errors');
    expect(compute(mock)).toEqual({
      'POS flag off': { code: 'FEATURE_DISABLED', switchedOff: true },
      'Not your venue': { code: 'FORBIDDEN', switchedOff: false },
      Offline: { code: '', switchedOff: false },
    });
  });
});
