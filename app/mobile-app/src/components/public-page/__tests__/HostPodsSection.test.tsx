import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { HostPodsSection } from '@/components/public-page/HostPodsSection';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
// The card's own states are covered in RequestEventCard.test — here only WHEN
// the section offers it, and for which host.
jest.mock('@/components/event-request', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    RequestEventCard: (p: { targetType: string; targetId: string; targetName: string }) => (
      <Text testID="request-event-card">{`${p.targetType}:${p.targetId}:${p.targetName}`}</Text>
    ),
  };
});

const pod = {
  id: 'p1',
  pod_id: 'POD-1',
  pod_title: 'Board Game Night',
  pod_date_time: new Date(Date.now() + 48 * 3_600_000).toISOString(),
  pod_type: 'PAID',
  pod_amount: 300,
  pod_attendees: [],
  seats_taken: 0,
  no_of_spots: 10,
  host_names: ['Asha'],
  pod_images_and_videos: [],
  club_id: 'c1',
  club_slug: 'club-1',
  pod_mode: 'PHYSICAL',
  place_label: 'Cafe Uno',
  place_detail: '',
};

beforeEach(() => {
  mockRequest.mockReset();
  mockNavigate.mockReset();
});

describe('HostPodsSection', () => {
  it("reads the host's live pods, names the host and opens a pod", async () => {
    mockRequest.mockResolvedValue({ pods: [pod] });
    renderWithProviders(<HostPodsSection hostUserId="h1" name="Asha" ownPage={false} />);
    await waitFor(() => expect(screen.getByTestId('club-pods-schedule')).toBeOnTheScreen());
    expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { user_id: 'h1' }, { auth: true });
    expect(screen.getByText('Pods by Asha')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Board Game Night'));
    expect(mockNavigate).toHaveBeenCalledWith('PodDetails', {
      clubSlug: 'club-1',
      podSlug: 'POD-1',
    });
  });

  it('with nothing coming up, shows the empty state and offers a visitor the request card', async () => {
    mockRequest.mockResolvedValue({ pods: [] });
    renderWithProviders(<HostPodsSection hostUserId="h1" name="Asha" ownPage={false} />);
    expect(await screen.findByTestId('request-event-card')).toHaveTextContent('HOST:h1:Asha');
    // The empty state draws an icon glyph beside its line, so read the line itself.
    expect(
      within(screen.getByTestId('host-page-no-pods')).getByText('No pods yet. Check back soon.'),
    ).toBeOnTheScreen();
  });

  it('never offers the host a request of themselves on their own page', async () => {
    mockRequest.mockResolvedValue({ pods: [] });
    renderWithProviders(<HostPodsSection hostUserId="h1" name="Asha" ownPage />);
    await waitFor(() => expect(screen.getByTestId('host-page-no-pods')).toBeOnTheScreen());
    expect(screen.queryByTestId('request-event-card')).toBeNull();
  });

  it('does not offer the card while the pods are still loading', () => {
    mockRequest.mockReturnValue(new Promise(() => undefined));
    renderWithProviders(<HostPodsSection hostUserId="h1" name="Asha" ownPage={false} />);
    expect(screen.getByTestId('host-page-pods-loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('request-event-card')).toBeNull();
  });

  it('logs a failed load and falls back to the empty state', async () => {
    const warn = jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
    mockRequest.mockRejectedValue(new Error('down'));
    renderWithProviders(<HostPodsSection hostUserId="h1" name="Asha" ownPage={false} />);
    await waitFor(() => expect(screen.getByTestId('host-page-no-pods')).toBeOnTheScreen());
    expect(warn).toHaveBeenCalledWith(
      'HostPodsSection',
      'pods',
      expect.objectContaining({ hostUserId: 'h1' }),
    );
    warn.mockRestore();
  });
});
