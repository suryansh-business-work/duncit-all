import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { VenueRequestReach } from '@/components/host-manage/HostPodsSection/VenueRequestReach';
import { VenueRequestRow } from '@/components/host-manage/HostPodsSection/VenueRequestRow';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/venue-chat/VenueChatContactSheet', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return {
    VenueChatContactSheet: ({ open }: { open: boolean }) =>
      open ? <V testID="contact-sheet-stub" /> : null,
  };
});

const mockedRequest = graphqlRequest as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('VenueRequestRow', () => {
  it('shows the request facts and no approval chip for an approved venue', () => {
    const onOpen = jest.fn();
    const onActions = jest.fn();
    renderWithProviders(
      <VenueRequestRow
        id="p1"
        title="Sunday board games"
        typeLabel="Paid"
        cover=""
        venueName="The Cafe"
        requestedOn="20 Jun"
        eventDate="4 Jul"
        approval={null}
        rejectedNote={null}
        footer={null}
        onOpen={onOpen}
        onActions={onActions}
      />,
    );
    expect(screen.getByText('The Cafe')).toBeOnTheScreen();
    expect(screen.getByText(/Requested on: 20 Jun/)).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-request-approval-p1')).toBeNull();
    fireEvent.press(screen.getByTestId('venue-request-open-p1'));
    fireEvent.press(screen.getByTestId('venue-request-actions-p1'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onActions).toHaveBeenCalledTimes(1);
  });
});

describe('VenueRequestReach', () => {
  it('opens this pod’s venue chat without reading the contact', () => {
    renderWithProviders(<VenueRequestReach podId="p1" />);
    fireEvent.press(screen.getByTestId('venue-request-chat-p1'));
    expect(mockNavigate).toHaveBeenCalledWith('VenueChat', { podId: 'p1' });
    expect(mockedRequest).not.toHaveBeenCalled();
  });

  it('reads the venue’s contact only when asked, then shows it', async () => {
    mockedRequest.mockResolvedValue({ venueChatRoom: { host: null, venue: null } });
    renderWithProviders(<VenueRequestReach podId="p1" />);
    expect(screen.queryByTestId('contact-sheet-stub')).toBeNull();
    expect(screen.getByText('Call Venue')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('venue-request-contact-p1'));
    await waitFor(() => expect(screen.getByTestId('contact-sheet-stub')).toBeOnTheScreen());
    expect(mockedRequest.mock.calls[0]?.[1]).toEqual({ podId: 'p1' });
  });
});
