import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';
import { logs } from '@duncit/logs';

import { LoyaltySidebarSection } from '@/components/Sidebar/loyalty/LoyaltySidebarSection';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { graphqlRequest } from '@/services/graphql.client';
import { useLoyaltyTeaserStore } from '@/stores/loyalty-teaser.store';
import { useThemeStore } from '@/stores/theme.store';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: jest.fn(() => false) }));

const request = graphqlRequest as jest.Mock;
const ITEMS = ['duncit-coin', 'gift-cards-buy', 'referral'];
const DATA = {
  myReferral: { coins_per_referral: 50 },
  giftCardStorefront: {
    currency_symbol: '₹',
    settings: { denominations: [1000, 500], min_amount: 100 },
  },
};

function renderCard(items: readonly string[] = ITEMS) {
  return renderWithProviders(
    <LoyaltySidebarSection
      id="loyalty"
      icon="loyalty"
      title="Loyalty"
      subtitle="Duncit Coin, Gift Cards"
      items={items}
    >
      <Text key="row">a row</Text>
    </LoyaltySidebarSection>,
  );
}

const tick = () => act(() => jest.advanceTimersByTime(2400));
const caption = () => screen.getByTestId('loyalty-caption');
const subtitle = () => screen.queryByTestId('sidebar-section-loyalty-subtitle');

beforeEach(() => {
  jest.useFakeTimers();
  useLoyaltyTeaserStore.getState().reset();
  request.mockResolvedValue(DATA);
  (useReduceMotion as jest.Mock).mockReturnValue(false);
});

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe('LoyaltySidebarSection', () => {
  it('cycles through what a referral earns and what a gift card costs', async () => {
    renderCard();
    await act(async () => undefined);
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    expect(screen.getByTestId('loyalty-art-coins')).toBeOnTheScreen();
    expect(screen.getAllByTestId('loyalty-coin', { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.getByTestId('loyalty-sweep', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(subtitle()).toBeNull();

    tick();
    expect(caption()).toHaveTextContent('Your friend gets 50 coins too');
    expect(screen.getByTestId('loyalty-art-friend')).toBeOnTheScreen();
    expect(screen.queryByTestId('loyalty-coin', { includeHiddenElements: true })).toBeNull();

    tick();
    expect(caption()).toHaveTextContent('Gift cards from ₹500');
    tick();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
  });

  it('shows its ordinary line while open, and rests once it has been looked at', async () => {
    renderCard();
    await act(async () => undefined);
    tick();
    fireEvent.press(screen.getByTestId('sidebar-section-loyalty-toggle'));
    expect(subtitle()).toHaveTextContent('Duncit Coin, Gift Cards');
    expect(screen.queryByTestId('loyalty-caption')).toBeNull();
    expect(screen.getByText('a row')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('sidebar-section-loyalty-toggle'));
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    tick();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    expect(screen.queryByTestId('loyalty-sweep', { includeHiddenElements: true })).toBeNull();
    // Asked once: closing and opening again does not ask twice.
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('stands still with reduced motion, in the dark scheme too', async () => {
    (useReduceMotion as jest.Mock).mockReturnValue(true);
    useThemeStore.setState({ scheme: 'dark' });
    renderCard();
    await act(async () => undefined);
    tick();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    expect(screen.queryByTestId('loyalty-sweep', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('loyalty-coin', { includeHiddenElements: true })).toBeNull();
    useThemeStore.setState({ scheme: 'light' });
  });

  it('holds a single line still when only one thing is on offer', async () => {
    renderCard(['gift-cards-buy']);
    await act(async () => undefined);
    tick();
    expect(caption()).toHaveTextContent('Gift cards from ₹500');
    expect(screen.queryByTestId('loyalty-sweep', { includeHiddenElements: true })).toBeNull();
  });

  it('keeps the ordinary card, and logs why, when the numbers cannot be read', async () => {
    const error = jest.spyOn(logs.mobileApp, 'error').mockImplementation(() => undefined);
    request.mockRejectedValue(new Error('offline'));
    renderCard();
    await act(async () => undefined);
    expect(subtitle()).toHaveTextContent('Duncit Coin, Gift Cards');
    expect(screen.queryByTestId('loyalty-caption')).toBeNull();
    expect(error).toHaveBeenCalledWith('loyalty-teaser', 'fetch', expect.anything());
    error.mockRestore();
  });

  it('says nothing about gift cards before they have a price', async () => {
    request.mockResolvedValue({ myReferral: { coins_per_referral: 0 } });
    renderCard();
    await act(async () => undefined);
    expect(subtitle()).toHaveTextContent('Duncit Coin, Gift Cards');
  });
});
