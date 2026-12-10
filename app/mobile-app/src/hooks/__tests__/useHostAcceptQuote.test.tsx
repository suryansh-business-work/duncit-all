import { renderHook, waitFor } from '@testing-library/react-native';

import { HostAcceptQuoteDocument } from '@/graphql/venue-offer';
import { useHostAcceptQuote } from '@/hooks/useHostAcceptQuote';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }));
const mockRequest = graphqlRequest as jest.Mock;

const answer = {
  ok: true,
  message: null,
  reason: null,
  payout: {
    side: 'HOST',
    min: { paid_guests: 8, amount: 916 },
    max: { paid_guests: 19, amount: 2136 },
  },
};

beforeEach(() => mockRequest.mockReset());

describe('useHostAcceptQuote', () => {
  it('asks nothing while the fields are not usable, or without a pod', () => {
    renderHook(() => useHostAcceptQuote('pod-1', null, false, 'failed'));
    renderHook(() => useHostAcceptQuote('', null, true, 'failed'));
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("asks for the pod's own terms when the host changed nothing", async () => {
    mockRequest.mockResolvedValue({ hostAcceptQuote: answer });
    const { result } = renderHook(() => useHostAcceptQuote('pod-1', null, true, 'failed'));
    await waitFor(() => expect(result.current.result).toEqual(answer));
    expect(mockRequest).toHaveBeenCalledWith(
      HostAcceptQuoteDocument,
      { pod_id: 'pod-1' },
      { auth: true },
    );
  });

  it('sends only the pod terms the host changed', async () => {
    mockRequest.mockResolvedValue({
      hostAcceptQuote: { ...answer, ok: false, message: 'You would earn nothing' },
    });
    const { result } = renderHook(() =>
      useHostAcceptQuote('pod-1', { min_paid_guests: 4 }, true, 'failed'),
    );
    await waitFor(() => expect(result.current.result?.ok).toBe(false));
    expect(mockRequest).toHaveBeenCalledWith(
      HostAcceptQuoteDocument,
      { pod_id: 'pod-1', pod_terms: { min_paid_guests: 4 } },
      { auth: true },
    );
  });
});
