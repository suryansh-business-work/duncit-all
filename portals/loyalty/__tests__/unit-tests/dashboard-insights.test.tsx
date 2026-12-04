/**
 * Loyalty > Overview — the plain-words insights (`buildInsights`), the rewards
 * owed total, and how the insights card, the liability doughnut and the KPI
 * strip behave with partial books.
 */
import { describe, expect, it, vi } from 'vitest';
import { renderHook, screen, within } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { buildInsights } from '../../src/pages/dashboard/insights';
import { totalLiability, type LoyaltyOverview } from '../../src/pages/dashboard/useLoyaltyOverview';
import LoyaltyInsights from '../../src/pages/dashboard/LoyaltyInsights';
import LiabilityChart from '../../src/pages/dashboard/LiabilityChart';
import LoyaltyKpis from '../../src/pages/dashboard/LoyaltyKpis';
import { renderWithProviders } from '../testkit';
import { makeCoinStats } from '../mocks/coin.mock';
import { makeGiftCardStats } from '../mocks/gift-card.mock';
import { makePhysicalStats } from '../mocks/physical.mock';
import { makeReferralStats } from '../mocks/referral.mock';

vi.mock('react-chartjs-2', () => ({
  Doughnut: ({ options }: { options: { plugins: { tooltip: { callbacks?: { label: (i: unknown) => string } } } } }) => (
    <div data-testid="doughnut">{options.plugins.tooltip.callbacks?.label({ label: 'Owed', raw: 1500 })}</div>
  ),
}));

const idle = { coins: false, cards: false, printed: false, referrals: false };
const overview = (over: Partial<LoyaltyOverview> = {}): LoyaltyOverview => ({ loading: idle, failed: false, ...over });

const t = renderHook(() => useTranslation()).result.current.t;
const lines = (o: LoyaltyOverview, months = 12) => buildInsights(t, o, months);
const byKey = (o: LoyaltyOverview, key: string) => lines(o).find((line) => line.key === key);

describe('totalLiability', () => {
  it('adds coins held, virtual value and printed coins only when all three books answered', () => {
    const full = overview({ coins: makeCoinStats(), cards: makeGiftCardStats(), printed: makePhysicalStats() });
    expect(totalLiability(full)).toBe(3800 + 19000 + 440000);
    expect(totalLiability(overview({ coins: makeCoinStats(), cards: makeGiftCardStats() }))).toBeNull();
  });
});

describe('buildInsights', () => {
  it('says nothing when no book has answered', () => {
    expect(lines(overview())).toEqual([]);
  });

  it('calls a coin book where members spent half or more good news, and skips the share when none was granted', () => {
    const spent = byKey(overview({ coins: makeCoinStats({ total_circulated: 2000, total_redeemed: 1000 }) }), 'coin-spent');
    expect(spent).toEqual({
      key: 'coin-spent',
      tone: 'success',
      text: 'Members have spent 50% of every coin ever granted; 3,800 coins are still with them.',
    });
    const none = overview({ coins: makeCoinStats({ total_circulated: 0, total_redeemed: 0 }) });
    expect(byKey(none, 'coin-spent')).toBeUndefined();
    expect(byKey(none, 'coin-window')?.tone).toBe('info');
  });

  it('reads nothing into a referral programme that has issued no codes', () => {
    expect(lines(overview({ referrals: makeReferralStats({ codes_issued: 0 }) }))).toEqual([]);
  });

  it('leaves out the conversion line before anyone joined, and the payout warning when every payout landed', () => {
    const quiet = overview({
      referrals: makeReferralStats({ total_referrals: 0, payouts_partial: 0, payouts_unpaid: 0 }),
    });
    expect(lines(quiet).map((line) => line.key)).toEqual(['referral-idle']);
    expect(byKey(quiet, 'referral-idle')?.text).toBe('1,210 of 1,250 referral codes have not brought a single signup yet.');
  });

  it('calls a conversion of half or more good news', () => {
    const strong = overview({ referrals: makeReferralStats({ conversion_pct: 50, awaiting_first_payment: 2 }) });
    expect(byKey(strong, 'referral-conversion')).toEqual({
      key: 'referral-conversion',
      tone: 'success',
      text: '50% of members who joined with a referral code have paid for something; 2 have not paid yet.',
    });
  });

  it('skips the redemption share of a card book that sold or printed nothing', () => {
    const empty = overview({
      cards: makeGiftCardStats({ sold_value: 0 }),
      printed: makePhysicalStats({ generated_coins: 0 }),
    });
    expect(lines(empty)).toEqual([]);
    const printed = overview({ printed: makePhysicalStats() });
    expect(byKey(printed, 'physical-redeemed')?.text).toBe(
      '25% of the coins printed on physical cards have been redeemed; 4,40,000 coins are still owed.',
    );
  });

  it('leaves out the liability share when Duncit owes nothing', () => {
    const zero = overview({
      coins: makeCoinStats({ total_outstanding: 0, total_circulated: 0 }),
      cards: makeGiftCardStats({ outstanding_value: 0, sold_value: 0 }),
      printed: makePhysicalStats({ outstanding_coins: 0, generated_coins: 0 }),
    });
    expect(byKey(zero, 'liability-coins')).toBeUndefined();
  });
});

describe('LoyaltyInsights', () => {
  it('says there is nothing to read yet once every book answered empty', () => {
    renderWithProviders(<LoyaltyInsights overview={overview()} months={12} />);
    expect(
      screen.getByText('Nothing to read yet — insights appear once coins, cards or referrals have activity.'),
    ).toBeInTheDocument();
  });

  it('spins while any book is still loading', () => {
    renderWithProviders(<LoyaltyInsights overview={overview({ loading: { ...idle, referrals: true } })} months={12} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

describe('LiabilityChart and LoyaltyKpis with partial books', () => {
  it('prices the tooltip in the coin book currency when the card book has not answered', () => {
    renderWithProviders(<LiabilityChart overview={overview({ coins: makeCoinStats({ currency_symbol: '$' }) })} />);
    expect(screen.getByTestId('doughnut')).toHaveTextContent('Owed: $1,500');
  });

  it('shows the amount bare when neither book carries a currency', () => {
    renderWithProviders(<LiabilityChart overview={overview({ printed: makePhysicalStats() })} />);
    expect(screen.getByTestId('doughnut')).toHaveTextContent('Owed: 1,500');
  });

  it('dashes every tile a missing book feeds, the total included', () => {
    renderWithProviders(
      <LoyaltyKpis
        overview={overview({ coins: makeCoinStats({ currency_symbol: '$' }), printed: makePhysicalStats() })}
      />,
    );
    const value = (label: string) =>
      within(
        screen.getAllByTestId('stat-card').find((card) => within(card).queryByText(label)) as HTMLElement,
      ).getByTestId('stat-value');
    expect(value('Total rewards owed')).toHaveTextContent('—');
    expect(value('Virtual card value not yet redeemed')).toHaveTextContent('—');
    expect(value('Referral conversion')).toHaveTextContent('—');
    expect(value('Referred members yet to pay')).toHaveTextContent('—');
    expect(value('Coins members hold')).toHaveTextContent('3,800');
  });
});
