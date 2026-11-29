import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { HostPageScreen } from '@/screens/HostPageScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

let mockRouteParams: Record<string, string> | undefined = { handle: 'asha' };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: mockRouteParams }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockRequest = graphqlRequest as jest.Mock;
// Who is looking: a guest unless a test signs somebody in.
let mockMe: { user_id: string } | null = null;
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: mockMe ? { me: mockMe } : null }) }));
// The pods read their own data and have their own suite — here only what the screen hands them.
jest.mock('@/components/public-page/HostPodsSection', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text } = require('react-native');
  return {
    HostPodsSection: (p: { hostUserId: string; ownPage: boolean }) => (
      <Text testID="host-pods-stub">{`${p.hostUserId}:${p.ownPage ? 'own' : 'visitor'}`}</Text>
    ),
  };
});

const host = (over: Record<string, unknown> = {}) => ({
  user_id: 'h1',
  username: 'asha',
  full_name: 'Asha Rao',
  first_name: 'Asha',
  last_name: 'Rao',
  profile_photo: null,
  bio: 'Board games every Friday',
  city: 'Pune',
  is_host: true,
  ...over,
});

const answer = (publicUserProfile: unknown) =>
  mockRequest.mockResolvedValue({ publicUserProfile, me: null });

beforeEach(() => {
  mockRequest.mockReset();
  mockMe = null;
  mockRouteParams = { handle: 'asha' };
});

describe('HostPageScreen', () => {
  it('reads the host by the handle in the link and shows a visitor who they are', async () => {
    answer(host());
    renderWithProviders(<HostPageScreen />);
    expect(screen.getByTestId('host-page-loading')).toBeOnTheScreen();
    expect(await screen.findByTestId('host-page-name')).toHaveTextContent('Asha Rao');
    expect(mockRequest).toHaveBeenCalledWith(
      expect.anything(),
      { user_id: 'asha' },
      { auth: true },
    );
    expect(screen.getByTestId('host-page-username')).toHaveTextContent('@asha');
    expect(screen.getByTestId('host-page-city')).toHaveTextContent('Pune');
    expect(screen.getByTestId('host-page-bio')).toHaveTextContent('Board games every Friday');
    expect(screen.getByTestId('host-pods-stub')).toHaveTextContent('h1:visitor');
    expect(screen.queryByTestId('own-public-page-notice')).toBeNull();
  });

  it('opens for the host on their own page — never not found — and says it is theirs', async () => {
    mockMe = { user_id: 'h1' };
    answer(host());
    renderWithProviders(<HostPageScreen />);
    expect(await screen.findByTestId('host-page-name')).toHaveTextContent('Asha Rao');
    expect(screen.queryByTestId('host-page-not-found')).toBeNull();
    expect(screen.getByTestId('own-public-page-notice')).toHaveTextContent(/This is your page/);
    expect(screen.getByTestId('host-pods-stub')).toHaveTextContent('h1:own');
  });

  it('treats a signed-in member who is not the host as a visitor', async () => {
    mockMe = { user_id: 'someone-else' };
    answer(host());
    renderWithProviders(<HostPageScreen />);
    expect(await screen.findByTestId('host-pods-stub')).toHaveTextContent('h1:visitor');
    expect(screen.queryByTestId('own-public-page-notice')).toBeNull();
  });

  it('leads with first + last name when the account has no full name', async () => {
    answer(host({ full_name: null }));
    renderWithProviders(<HostPageScreen />);
    expect(await screen.findByTestId('host-page-name')).toHaveTextContent('Asha Rao');
  });

  it('says the page is not available for an account that is not a host', async () => {
    answer(host({ is_host: false }));
    renderWithProviders(<HostPageScreen />);
    // The empty state draws an icon glyph beside its line, so read the line itself.
    const notFound = await screen.findByTestId('host-page-not-found');
    expect(within(notFound).getByText('This host page is not available.')).toBeOnTheScreen();
  });

  it('says the page is not available for a handle nobody has', async () => {
    mockRouteParams = { handle: 'nobody' };
    answer(null);
    renderWithProviders(<HostPageScreen />);
    expect(await screen.findByTestId('host-page-not-found')).toBeOnTheScreen();
  });

  it('offers a retry when the host cannot be read, and shows the page once it can', async () => {
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<HostPageScreen />);
    const failed = await screen.findByTestId('host-page-error');
    expect(
      within(failed).getByText("We couldn't load this page. Please try again."),
    ).toBeOnTheScreen();
    answer(host());
    fireEvent.press(screen.getByText('Retry'));
    await waitFor(() => expect(screen.getByTestId('host-page-name')).toHaveTextContent('Asha Rao'));
  });
});
