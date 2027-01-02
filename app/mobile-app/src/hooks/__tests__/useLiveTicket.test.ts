import { act, renderHook } from '@testing-library/react-native';

import { LiveTicketStatusDocument } from '@/graphql/live-roles';
import { TICKET_POLL_MS, useLiveTicket } from '@/hooks/useLiveTicket';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));

const ticketFor = (id: string) => ({
  myEventTicketForPod: { id, status: 'VALID', qr_token_image: `data:${id}` },
});

describe('useLiveTicket', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('ignores a status that answers after the sheet has moved to another pod', async () => {
    let answerLate: (value: unknown) => void = () => undefined;
    mockRequest.mockImplementation((document: unknown, { podId }: { podId: string }) => {
      if (document === LiveTicketStatusDocument) {
        return new Promise((resolve) => {
          answerLate = resolve;
        });
      }
      return Promise.resolve(ticketFor(podId));
    });
    const view = renderHook(({ podId }: { podId: string }) => useLiveTicket(podId), {
      initialProps: { podId: 'a' },
    });
    await act(async () => {});
    // The first pod's status read is now in flight.
    act(() => {
      jest.advanceTimersByTime(TICKET_POLL_MS);
    });
    const firstPodAnswer = answerLate;

    view.rerender({ podId: 'b' });
    await act(async () => {});
    await act(async () => {
      firstPodAnswer({ myEventTicketForPod: { id: 'a', status: 'CHECKED_IN' } });
    });

    expect(view.result.current.ticket?.id).toBe('b');
    expect(view.result.current.checkedIn).toBe(false);
  });
});
