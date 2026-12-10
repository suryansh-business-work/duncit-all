import { renderHook, waitFor } from '@testing-library/react-native';

import { VenueOfferModel } from '@/generated/graphql/graphql';
import { VenueOfferPayoutDocument } from '@/graphql/venue-offer';
import { useOfferPayout } from '@/hooks/useOfferPayout';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }));
const mockRequest = graphqlRequest as jest.Mock;

const vars = {
  venue_id: 'venue-1',
  offer: {
    start_at: '2026-09-02T10:00:00.000Z',
    end_at: '2026-09-02T12:00:00.000Z',
    model: VenueOfferModel.PerGuest,
    rate: 300,
    pax: 20,
    offerings: ['A projector'],
  },
  host_user_id: 'host-1',
  pod_terms: { ticket_price: 500, min_paid_guests: 8 },
};

beforeEach(() => mockRequest.mockReset());

describe('useOfferPayout', () => {
  it('asks nothing without a complete offer', () => {
    const { result } = renderHook(() => useOfferPayout(null, 'failed'));
    expect(result.current).toEqual({ result: null, error: null, isLoading: false });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("asks the venue's quote with the pod terms and returns the host's payout", async () => {
    const answer = {
      ok: true,
      message: null,
      payout: {
        side: 'HOST',
        min: { paid_guests: 8, amount: 916 },
        max: { paid_guests: 19, amount: 2136 },
      },
    };
    mockRequest.mockResolvedValue({ venueOfferQuote: answer });
    const { result } = renderHook(() => useOfferPayout(vars, 'failed'));
    await waitFor(() => expect(result.current.result).toEqual(answer));
    expect(mockRequest).toHaveBeenCalledWith(VenueOfferPayoutDocument, vars, { auth: true });
  });
});
