import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import { onVenueRequestsChanged } from '@duncit/utils';
import { useOfferMutation } from '../src/offers/useOfferMutation';

const ANSWER = gql`
  mutation Answer($slot_id: ID!) {
    approveVenueSlotRequest(slot_id: $slot_id) {
      id
    }
  }
`;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MockedProvider
    mockLinkDefaultOptions={{ delay: 0 }}
    mocks={[{ request: { query: ANSWER, variables: { slot_id: 's1' } }, result: { data: { approveVenueSlotRequest: { id: 's1' } } } }]}
  >
    {children}
  </MockedProvider>
);

describe('answering a booking offer', () => {
  it("tells the venue's waiting-requests card to read again", async () => {
    const listener = vi.fn();
    const leave = onVenueRequestsChanged(listener);
    const onDone = vi.fn();
    const { result } = renderHook(() => useOfferMutation(ANSWER, { side: 'VENUE', slot_id: 's1' }, vi.fn(), onDone), { wrapper });

    await act(() => result.current.run({}, 'Accepted'));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    leave();
  });
});
