import { VenueTableStatus } from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import { isFeatureOff, TABLE_STATUS_ORDER } from '../tableModel';

describe('tableModel', () => {
  it('offers this app’s own statuses in the shared order: free, occupied, cleaning, reserved', () => {
    expect(TABLE_STATUS_ORDER).toEqual([
      VenueTableStatus.Available,
      VenueTableStatus.InUse,
      VenueTableStatus.Cleaning,
      VenueTableStatus.Reserved,
    ]);
  });

  it('knows a switched-off feature only by its FEATURE_DISABLED code', () => {
    expect(isFeatureOff(new ApiError('off', 200, { code: 'FEATURE_DISABLED' }))).toBe(true);
    expect(isFeatureOff(new ApiError('nope', 200, { code: 'FORBIDDEN' }))).toBe(false);
    expect(isFeatureOff(new Error('network'))).toBe(false);
  });
});
