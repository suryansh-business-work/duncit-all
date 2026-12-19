import { centre, nearbyMap } from '@/test-nearby-fixture';
import { findNearbyDefaults } from '../find-nearby.types';

/** What the form starts on. */

it('starts on the address, radius and types the list has now', () => {
  const map = nearbyMap({ radius_km: 12, types: ['VENUE'] });
  expect(findNearbyDefaults(map, [centre({ key: 'other' }), centre()])).toMatchObject({
    centre_key: 'event-1',
    radius_km: 12,
    types: ['VENUE'],
  });
});

it('starts on the first address when the one it had is gone, and on none without any', () => {
  expect(findNearbyDefaults(nearbyMap(), [centre({ key: 'other' })]).centre_key).toBe('other');
  expect(findNearbyDefaults(nearbyMap(), []).centre_key).toBe('');
});
