/**
 * The Create Pod schema the page builds for its reader: the minimum paid guests
 * is required beside a priced offer, except at a venue the reader owns — the
 * hook names that venue from the venues list and the signed-in account.
 */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fallbackT } from '../../../../i18n/fallback';
import { blankCreatePodForm, type CreatePodFormValues, type CreatePodVenue } from '../create-pod.types';
import { useCreatePodSchema } from '../useCreatePodSchema';

const h = vi.hoisted(() => ({ me: { user_id: 'host-1' } as { user_id: string } | undefined }));
vi.mock('../../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me }) }));
vi.mock('../../../../hooks/usePricing', () => ({ usePricing: () => ({ currency: 'INR' }) }));
vi.mock('../../../../utils/smartIncentive', () => ({ useSmartIncentiveSettings: () => ({ enabled: false, maxPct: 0 }) }));
vi.mock('../usePodMinAdvance', () => ({ usePodMinAdvance: () => null }));

const VENUES: CreatePodVenue[] = [
  { id: 'venue-other', venue_name: 'Indiranagar Courts', location_id: 'loc-1', owner_user_id: 'owner-9' },
  { id: 'venue-own', venue_name: 'My Studio', location_id: 'loc-1', owner_user_id: 'host-1' },
  { id: 'venue-unowned', venue_name: 'Open Hall', location_id: 'loc-1', owner_user_id: null },
];

/** A paid pod for 20 sending a per-guest offer to `venue_id`, with no minimum typed. */
const offerTo = (venueId: string): CreatePodFormValues => ({
  ...blankCreatePodForm,
  pod_mode: 'PHYSICAL',
  venue_id: venueId,
  pod_type: 'PAID',
  pod_amount: 500,
  no_of_spots: 20,
  venue_offer_model: 'PER_GUEST',
  venue_offer_rate: '300',
});

function minIssue(venueId: string) {
  const { result } = renderHook(() => useCreatePodSchema(fallbackT, VENUES));
  return result.current.safeParse(offerTo(venueId)).error?.issues.find((issue) => issue.path[0] === 'min_paid_guests')?.message;
}

beforeEach(() => {
  h.me = { user_id: 'host-1' };
});

describe('useCreatePodSchema — minimum paid guests', () => {
  it('requires it beside an offer to someone else’s venue', () => {
    expect(minIssue('venue-other')).toBe('Enter a whole number from 1 to 19');
  });

  it('lets the reader’s own venue leave it empty', () => {
    expect(minIssue('venue-own')).toBeUndefined();
  });

  it('requires it at a venue with no owner on file, and while the account is not known yet', () => {
    expect(minIssue('venue-unowned')).toBe('Enter a whole number from 1 to 19');
    h.me = undefined;
    expect(minIssue('venue-own')).toBe('Enter a whole number from 1 to 19');
  });
});
