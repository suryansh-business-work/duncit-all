import { describe, expect, it } from 'vitest';
import { NEARBY_PODS_LIMITS, groupNearbyByPlace } from '../src/nearby-pods';

describe('NEARBY_PODS_LIMITS', () => {
  it('keeps the defaults inside the range the server accepts', () => {
    const l = NEARBY_PODS_LIMITS;
    expect(l.radiusDefaultKm).toBeGreaterThanOrEqual(l.radiusMinKm);
    expect(l.radiusDefaultKm).toBeLessThanOrEqual(l.radiusMaxKm);
    expect(l.podsDefault).toBeGreaterThanOrEqual(l.podsMin);
    expect(l.podsDefault).toBeLessThanOrEqual(l.podsMax);
    expect([l.radiusMaxKm, l.podsMax]).toEqual([25, 100]);
  });
});

describe('groupNearbyByPlace', () => {
  it('puts pods at the same coordinates on one pin, in the server order', () => {
    const places = groupNearbyByPlace([
      { pod: 'sketch', distance_km: 0, lat: 26.84, lng: 80.94 },
      { pod: 'loops', distance_km: 0, lat: 26.84, lng: 80.94 },
      { pod: 'run', distance_km: 2.01, lat: 26.86, lng: 80.94 },
    ]);
    expect(places).toEqual([
      { key: '26.84,80.94', lat: 26.84, lng: 80.94, distance_km: 0, pods: ['sketch', 'loops'] },
      { key: '26.86,80.94', lat: 26.86, lng: 80.94, distance_km: 2.01, pods: ['run'] },
    ]);
  });

  it('answers no pins for no pods', () => {
    expect(groupNearbyByPlace([])).toEqual([]);
  });
});
