import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { VENUE_CHAT_THREADS_PAGE } from '@duncit/utils';
import VenueChatsPage from '..';
import { MY_VENUE_CHAT_THREADS } from '../queries';
import { MY_VENUES_SWITCHER } from '../../venue-manage-page/queries';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';

vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({ formatDateTime: (d: string) => `when:${d}` }),
}));

const mocks = [
  {
    request: { query: MY_VENUES_SWITCHER },
    result: {
      data: {
        myVenues: [{ __typename: 'Venue', id: 'v1', venue_name: 'Hall', city: 'Pune', status: 'APPROVED' }],
      },
    },
  },
  {
    request: {
      query: MY_VENUE_CHAT_THREADS,
      variables: { venue_id: 'v1', limit: VENUE_CHAT_THREADS_PAGE, offset: 0 },
    },
    result: {
      data: {
        myVenueChatThreads: {
          __typename: 'VenueChatThreadPage',
          total: 1,
          rows: [
            {
              __typename: 'VenueChatThread',
              pod_id: 'p1',
              pod_title: 'Morning Run',
              venue_name: 'Hall',
              host_name: 'Meera',
              host_photo: null,
              last_message: 'See you at six',
              last_message_is_photo: false,
              last_message_at: null,
              unread_count: 0,
            },
          ],
        },
      },
    },
  },
];

describe('VenueChatsPage', () => {
  it('lists the picked venue chats in one card whose list rises on entry', async () => {
    render(
      <MockedProvider mocks={mocks}>
        <MemoryRouter>
          <VenueChatsPage />
        </MemoryRouter>
      </MockedProvider>,
    );
    // The host names the row; the pod leads the line under it.
    const title = await screen.findByText('Meera');
    expect(screen.getByText('Morning Run · See you at six')).toBeInTheDocument();
    const list = title.closest('ul') as HTMLElement;
    expect(screen.getByTestId('venue-chats')).toContainElement(list);
    expect(isAnimated(list.firstElementChild as Element)).toBe(true);
  });
});
