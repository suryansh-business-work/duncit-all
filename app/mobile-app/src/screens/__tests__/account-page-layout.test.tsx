/** Account-side pages: the shared page padding, and what each shows on it. */
import { screen } from '@testing-library/react-native';
import { spacing } from '@duncit/auth-tokens';

import { RefreshScrollView } from '@/components/PullToRefresh';
import { ChangeRequestsScreen, VenueChangeRequestsScreen } from '@/screens/ChangeRequestsScreen';
import { CommPreferenceScreen } from '@/screens/CommPreferenceScreen';
import { GiftCardsScreen } from '@/screens/GiftCardsScreen';
import { MembershipScreen } from '@/screens/MembershipScreen';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

const mockCommPreference = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, goBack: jest.fn(), navigate: jest.fn() }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useCommPreference', () => ({ useCommPreference: () => mockCommPreference() }));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: undefined }) }));
jest.mock('@/hooks/useGiftCards', () => ({
  useFinanceCurrency: () => '₹',
  useGiftCards: () => ({
    storefront: { design: null },
    isLoading: false,
    hasError: false,
    cards: null,
    cardsLoading: false,
    cardsError: false,
    refreshCards: jest.fn(),
  }),
}));
jest.mock('@/components/change-requests/ChangeRequestBoard', () => {
  const { Text: MockText } = jest.requireActual('react-native');
  return {
    ChangeRequestBoard: ({ role }: { role?: string }) => (
      <MockText testID="board">{role ?? 'ALL'}</MockText>
    ),
  };
});

describe('Change Requests', () => {
  it.each([
    [ChangeRequestsScreen, 'change-requests-screen', 'ALL'],
    [VenueChangeRequestsScreen, 'venue-change-requests-screen', 'VENUE'],
  ])('starts 8px under its header with the page gutter (%#)', (Screen, testID, role) => {
    renderWithProviders(<Screen />);
    expect(screen.getByTestId(testID)).toBeOnTheScreen();
    expect(screen.getByTestId('board')).toHaveTextContent(role);
    expect(screen.UNSAFE_getByType(RefreshScrollView).props.contentContainerStyle).toEqual({
      paddingTop: spacing.sm,
      paddingHorizontal: spacing.screen,
      paddingBottom: spacing.xxl,
    });
  });
});

describe('Communication Preferences', () => {
  it('lists only the channels the server sent', () => {
    mockCommPreference.mockReturnValue({
      isLoading: false,
      loadFailed: false,
      preference: {
        channels: [
          {
            channel: 'EMAIL',
            destination: 'asha@x.com',
            reachable: true,
            auth_enabled: true,
            auth_locked: false,
          },
        ],
      },
    });
    renderWithProviders(<CommPreferenceScreen />);
    expect(screen.getByTestId('comm-channel-EMAIL')).toBeOnTheScreen();
    expect(screen.queryByTestId('comm-channel-SMS')).toBeNull();
    expect(screen.getByTestId('comm-channel-MARKETING')).toBeOnTheScreen();
  });
});

describe('Gift Cards', () => {
  it('opens on the Buy tab and says when there is no card to buy', () => {
    renderWithProviders(<GiftCardsScreen />);
    expect(screen.getByTestId('gift-cards-tab-buy')).toBeOnTheScreen();
    expect(screen.getByTestId('gift-cards-unavailable')).toBeOnTheScreen();
  });
});

describe('Membership', () => {
  it('says there are no plans yet, over the notify card', async () => {
    (graphqlRequest as jest.Mock).mockResolvedValue({
      membershipPricing: { plans: [], benefits: [], is_subscribed: true },
    });
    renderWithProviders(<MembershipScreen />);
    expect(await screen.findByTestId('membership-empty')).toBeOnTheScreen();
    expect(screen.getByTestId('membership-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('membership-notify-done')).toBeOnTheScreen();
  });

  it('lists every tier one under the other, in the admin order', async () => {
    const plan = (key: string, extra: object = {}) => ({
      id: key,
      key,
      name: key,
      tagline: '',
      price_label: '199',
      price_note: '',
      badge_label: '',
      accent_color: '',
      cta_label: 'Coming soon',
      ...extra,
    });
    (graphqlRequest as jest.Mock).mockResolvedValue({
      membershipPricing: {
        plans: [
          plan('plus', { badge_label: 'Popular', tagline: 'More pods', price_note: 'per month' }),
          plan('pro', { accent_color: '#123456' }),
        ],
        benefits: [],
        is_subscribed: false,
      },
    });
    renderWithProviders(<MembershipScreen />);
    const list = await screen.findByTestId('membership-plans');
    expect(list).toContainElement(screen.getByTestId('membership-plan-plus'));
    expect(list).toContainElement(screen.getByTestId('membership-plan-pro'));
    expect(screen.getByText('Popular')).toBeOnTheScreen();
    expect(screen.getByText('More pods')).toBeOnTheScreen();
  });
});
