import { act, fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';

import LoyaltyMenuSection from '../LoyaltyMenuSection';
import { LOYALTY_TEASER } from '../queries';

const reduce = vi.hoisted(() => ({ value: false }));
vi.mock('@mui/material', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mui/material')>()),
  useMediaQuery: () => reduce.value,
}));

const ITEMS = ['duncit-coin', 'gift-cards-buy', 'referral'];
const answer = {
  request: { query: LOYALTY_TEASER },
  result: {
    data: {
      myReferral: { __typename: 'MyReferral', coins_per_referral: 50 },
      giftCardStorefront: {
        __typename: 'GiftCardStorefront',
        currency_symbol: '₹',
        settings: { __typename: 'GiftCardSettings', denominations: [1000, 500], min_amount: 100 },
      },
    },
  },
};

function renderCard({ items = ITEMS, mock = answer as object, mode = 'light' as 'light' | 'dark' } = {}) {
  render(
    <MockedProvider mocks={[mock as never]}>
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <LoyaltyMenuSection id="loyalty" icon="loyalty" title="Loyalty" subtitle="Duncit Coin, Gift Cards" items={items}>
          <div key="row">a row</div>
        </LoyaltyMenuSection>
      </ThemeProvider>
    </MockedProvider>,
  );
}

const settle = () => act(() => vi.advanceTimersByTimeAsync(50));
const tick = () => act(() => vi.advanceTimersByTimeAsync(2400));
const caption = () => screen.getByTestId('loyalty-caption');
const toggle = () => screen.getByTestId('sidebar-section-loyalty-toggle');

describe('LoyaltyMenuSection', () => {
  beforeEach(() => {
    reduce.value = false;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('cycles through what a referral earns and what a gift card costs', async () => {
    renderCard();
    await settle();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    expect(screen.getByTestId('loyalty-art-coins')).toBeInTheDocument();
    expect(screen.getAllByTestId('loyalty-coin')).toHaveLength(3);
    expect(screen.getByTestId('loyalty-sweep')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-section-loyalty-subtitle')).toBeNull();
    // The name a screen reader hears does not change under it.
    expect(toggle()).toHaveAccessibleName('Loyalty Duncit Coin, Gift Cards');

    await tick();
    expect(caption()).toHaveTextContent('Your friend gets 50 coins too');
    expect(screen.queryByTestId('loyalty-coin')).toBeNull();
    await tick();
    expect(caption()).toHaveTextContent('Gift cards from ₹500');
    await tick();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
  });

  it('shows its ordinary line while open, and rests once it has been looked at', async () => {
    renderCard({ mode: 'dark' });
    await settle();
    await tick();
    fireEvent.click(toggle());
    expect(screen.getByTestId('sidebar-section-loyalty-subtitle')).toHaveTextContent('Duncit Coin, Gift Cards');
    expect(screen.queryByTestId('loyalty-caption')).toBeNull();
    expect(screen.getByText('a row')).toBeInTheDocument();

    fireEvent.click(toggle());
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    await tick();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    expect(screen.queryByTestId('loyalty-sweep')).toBeNull();
  });

  it('stands still with reduced motion', async () => {
    reduce.value = true;
    renderCard();
    await settle();
    await tick();
    expect(caption()).toHaveTextContent('Refer a friend, get 50 Duncit Coins');
    expect(screen.queryByTestId('loyalty-sweep')).toBeNull();
    expect(screen.queryByTestId('loyalty-coin')).toBeNull();
  });

  it('holds a single line still when only one thing is on offer', async () => {
    renderCard({ items: ['gift-cards-buy'] });
    await settle();
    await tick();
    expect(caption()).toHaveTextContent('Gift cards from ₹500');
    expect(screen.queryByTestId('loyalty-sweep')).toBeNull();
  });

  it('keeps the ordinary card, and logs why, when the numbers cannot be read', async () => {
    const error = vi.spyOn(logs.mWeb, 'error').mockImplementation(() => undefined);
    renderCard({ mock: { request: { query: LOYALTY_TEASER }, error: new Error('offline') } });
    await settle();
    expect(screen.getByTestId('sidebar-section-loyalty-subtitle')).toHaveTextContent('Duncit Coin, Gift Cards');
    expect(screen.queryByTestId('loyalty-caption')).toBeNull();
    expect(error).toHaveBeenCalledWith('loyalty-teaser', 'fetch', expect.anything());
  });
});
