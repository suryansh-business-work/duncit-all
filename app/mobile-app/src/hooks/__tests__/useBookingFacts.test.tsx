import { renderHook, waitFor } from '@testing-library/react-native';

import { PodBookingPaymentDocument, PodBookingTicketDocument } from '@/graphql/pod-history';
import { useBookingFacts } from '@/hooks/useBookingFacts';
import { graphqlRequest } from '@/services/graphql.client';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockedRequest = graphqlRequest as jest.Mock;

const answer = (doc: unknown) =>
  Promise.resolve(
    doc === PodBookingTicketDocument
      ? { myEventTicketForPod: { id: 'tk' } }
      : { myPayment: { id: 'pay' } },
  );

beforeEach(() => mockedRequest.mockReset().mockImplementation(answer));

describe('useBookingFacts', () => {
  it('reads the door ticket of the pod and the payment of the booking', async () => {
    const { result } = renderHook(() => useBookingFacts('pod1', 'pay1'));
    await waitFor(() => expect(result.current.ticket).toEqual({ id: 'tk' }));
    await waitFor(() => expect(result.current.payment).toEqual({ id: 'pay' }));
    expect(mockedRequest).toHaveBeenCalledWith(
      PodBookingTicketDocument,
      { podId: 'pod1' },
      { auth: true },
    );
    expect(mockedRequest).toHaveBeenCalledWith(
      PodBookingPaymentDocument,
      { id: 'pay1' },
      { auth: true },
    );
  });

  it('asks for nothing without a pod or a payment', () => {
    const { result } = renderHook(() => useBookingFacts(null, null));
    expect(mockedRequest).not.toHaveBeenCalled();
    expect(result.current).toEqual({ ticket: null, payment: null });
  });

  it('leaves both missing when the server has none', async () => {
    mockedRequest.mockResolvedValue({ myEventTicketForPod: null, myPayment: null });
    const { result } = renderHook(() => useBookingFacts('pod1', 'pay1'));
    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(2));
    expect(result.current).toEqual({ ticket: null, payment: null });
  });

  it('leaves both missing when a read fails', async () => {
    mockedRequest.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useBookingFacts('pod1', 'pay1'));
    await waitFor(() => expect(mockedRequest).toHaveBeenCalledTimes(2));
    expect(result.current).toEqual({ ticket: null, payment: null });
  });

  it('ignores an answer that arrives after the screen is gone', async () => {
    let finish: () => void = () => undefined;
    const held = new Promise((resolve) => {
      finish = () => resolve({ myEventTicketForPod: { id: 'late' }, myPayment: { id: 'late' } });
    });
    mockedRequest.mockReturnValue(held);
    const { result, unmount } = renderHook(() => useBookingFacts('pod1', 'pay1'));
    unmount();
    finish();
    await held;
    expect(result.current).toEqual({ ticket: null, payment: null });
  });
});
