/**
 * The Loyalty console's routes: the login page stands alone, every other screen
 * sits inside the console chrome (LoyaltyAppShell → PortalAppShell), an unknown
 * address lands on the overview, and the virtual cards and logs tables open a
 * card's own page.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import App from '../../src/App';
import { appConfig } from '../../src/config/app-config';
import { resetTableControls, tableControls } from './mocks/table';
import { renderWithProviders } from '../testkit';
import { dashboardLayoutMock } from '../mocks/dashboard-layout.mock';
import { coinStatsMock } from '../mocks/coin.mock';
import { giftCardCurrencyMock, giftCardStatsMock, makeGiftCardRow, makeGiftCardTxn } from '../mocks/gift-card.mock';
import { physicalStatsMock } from '../mocks/physical.mock';
import { referralStatsMock } from '../mocks/referral.mock';
import { virtualDetailMock } from '../mocks/virtual-detail.mock';

const session = vi.hoisted(() => ({
  getToken: () => 'token',
  clearToken: () => undefined,
  hasAppAccess: () => true,
}));

vi.mock('../../src/runtime', () => ({
  runtime: { LoginPage: () => <div data-testid="login-page">Sign in</div>, session },
}));

const shellProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }));
vi.mock('@duncit/shell', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  PortalAppShell: ({ children, ...props }: { children: React.ReactNode } & Record<string, unknown>) => {
    shellProps.last = props;
    return <div data-testid="portal-shell">{children}</div>;
  },
}));

vi.mock('react-chartjs-2', () => ({ Bar: () => null, Doughnut: () => null }));

beforeEach(() => {
  resetTableControls();
  shellProps.last = null;
});

describe('App routes', () => {
  it('shows the login page on its own, outside the console chrome', () => {
    renderWithProviders(<App />, { initialEntries: ['/login'] });
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
    expect(screen.queryByTestId('portal-shell')).not.toBeInTheDocument();
  });

  it('sends an unknown address to the overview, inside the console chrome with detailed change logs', async () => {
    renderWithProviders(<App />, {
      initialEntries: ['/no-such-screen'],
      mocks: [
        coinStatsMock(12),
        giftCardStatsMock(12),
        physicalStatsMock(12),
        referralStatsMock(12),
        dashboardLayoutMock('loyalty.home'),
      ],
    });
    expect(await screen.findByRole('heading', { name: 'Loyalty overview' })).toBeInTheDocument();
    expect(screen.getByTestId('portal-shell')).toBeInTheDocument();
    expect(shellProps.last).toMatchObject({
      config: appConfig,
      nav: appConfig.nav,
      clearToken: session.clearToken,
      hasAppAccess: session.hasAppAccess,
      profileTo: '/profile',
      detailedChangeLogs: true,
    });
  });

  it('opens a virtual card’s own page from the cards table', async () => {
    tableControls.rowsByKey = { giftCardsTable: [makeGiftCardRow()] };
    renderWithProviders(<App />, {
      initialEntries: ['/gift-cards/virtual/cards'],
      mocks: [giftCardCurrencyMock(), virtualDetailMock('gc-1')],
    });
    fireEvent.click(await screen.findByTestId('row-open'));
    expect(await screen.findByRole('heading', { name: 'DUN-GC-7Q2X' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All virtual cards' })).toHaveAttribute('href', '/gift-cards/virtual/cards');
  });

  it('opens the card a ledger row belongs to from the logs table', async () => {
    tableControls.rowsByKey = { giftCardTransactionsTable: [makeGiftCardTxn({ gift_card_id: 'gc-1' })] };
    renderWithProviders(<App />, {
      initialEntries: ['/gift-cards/virtual/logs'],
      mocks: [giftCardCurrencyMock(), virtualDetailMock('gc-1')],
    });
    fireEvent.click(await screen.findByTestId('row-open'));
    expect(await screen.findByRole('heading', { name: 'DUN-GC-7Q2X' })).toBeInTheDocument();
  });
});
