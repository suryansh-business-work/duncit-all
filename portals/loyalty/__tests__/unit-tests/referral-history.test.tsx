/**
 * Loyalty > Refer & Earn > Referrals — who referred whom (both people, what each
 * side was paid, whether the newcomer has paid since) and every member's code
 * with what it has brought in. Plus the top-referrers ranking's fallbacks.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { ReferralHistoryPage } from '../../src/pages/referrals';
import TopReferrersCard from '../../src/pages/referrals/TopReferrersCard';
import { conversionText } from '../../src/pages/referrals/cells';
import { resetTableControls, tableControls } from './mocks/table';
import { renderWithProviders } from '../testkit';
import { makeReferralRow, makeReferrerRow, makeTopReferrer } from '../mocks/referral.mock';

beforeEach(() => {
  resetTableControls();
});

const tables = () => screen.getAllByTestId('duncit-table');
const cell = (table: number, row: number, field: string) =>
  within(within(tables()[table]).getAllByTestId('table-row')[row]).getByTestId(`cell-${field}`);

describe('conversionText', () => {
  it('reads paid-since over joined to one decimal, and 0% when nobody joined', () => {
    expect(conversionText(1, 3)).toBe('33.3%');
    expect(conversionText(2, 2)).toBe('100%');
    expect(conversionText(0, 0)).toBe('0%');
  });
});

describe('ReferralHistoryPage', () => {
  it('counts both tables and shows each referral and each code the way they were paid', async () => {
    tableControls.rowsByKey = {
      referralsTable: [
        makeReferralRow(),
        makeReferralRow({
          id: 'ref-2',
          code: 'DUN-MEERA2',
          referrer_name: '',
          referrer_email: null,
          referred_name: null,
          referred_email: null,
          referrer_coins: 0,
          referred_coins: 50,
          payout_status: 'PARTIAL',
          converted: false,
        }),
        makeReferralRow({ id: 'ref-3', payout_status: 'UNPAID', referrer_coins: 0, referred_coins: 0 }),
      ],
      referrersTable: [
        makeReferrerRow(),
        makeReferrerRow({ id: 'code-2', name: '', user_id: 'u-idle', joined: 0, converted: 0, coins_earned: 0, last_referral_at: null }),
      ],
    };
    renderWithProviders(<ReferralHistoryPage />);

    expect(await screen.findByRole('heading', { name: 'Who referred whom' })).toBeInTheDocument();
    await waitFor(() => expect(within(tables()[0]).getAllByTestId('table-row')).toHaveLength(3));
    await waitFor(() => expect(within(tables()[1]).getAllByTestId('table-row')).toHaveLength(2));
    const history = screen.getByRole('heading', { name: 'Who referred whom' });
    expect(within(history.parentElement as HTMLElement).getByText('3')).toBeInTheDocument();
    const referrers = screen.getByRole('heading', { name: 'Referrers' });
    expect(within(referrers.parentElement as HTMLElement).getByText('2')).toBeInTheDocument();

    expect(cell(0, 0, 'referrer')).toHaveTextContent('Asha Rao');
    expect(cell(0, 0, 'referred')).toHaveTextContent('Ravi Kumar');
    expect(cell(0, 0, 'code')).toHaveTextContent('DUN-ASHA01');
    expect(cell(0, 0, 'referrer_coins')).toHaveTextContent('1,500');
    expect(cell(0, 0, 'referred_coins')).toHaveTextContent('50');
    expect(cell(0, 0, 'payout_status')).toHaveTextContent('Both sides paid');
    expect(cell(0, 0, 'converted')).toHaveTextContent('Paid');
    // No name on file: the person is identified by their id.
    expect(cell(0, 1, 'referrer')).toHaveTextContent('u-asha');
    expect(cell(0, 1, 'referred')).toHaveTextContent('u-ravi');
    expect(cell(0, 1, 'payout_status')).toHaveTextContent('One side paid');
    expect(cell(0, 1, 'converted')).toHaveTextContent('Not yet');
    expect(cell(0, 2, 'payout_status')).toHaveTextContent('Not paid');

    expect(cell(1, 0, 'member')).toHaveTextContent('Asha Rao');
    expect(cell(1, 0, 'code')).toHaveTextContent('DUN-ASHA01');
    expect(cell(1, 0, 'joined')).toHaveTextContent('3');
    expect(cell(1, 0, 'converted')).toHaveTextContent('1');
    expect(cell(1, 0, 'conversion')).toHaveTextContent('33.3%');
    expect(cell(1, 0, 'coins_earned')).toHaveTextContent('1,150');
    expect(cell(1, 0, 'last_referral_at')).not.toHaveTextContent('No signups yet');
    expect(cell(1, 1, 'member')).toHaveTextContent('u-idle');
    expect(cell(1, 1, 'conversion')).toHaveTextContent('0%');
    expect(cell(1, 1, 'last_referral_at')).toHaveTextContent('No signups yet');
  });

  it('says so when nobody has referred anyone and no member holds a code', async () => {
    renderWithProviders(<ReferralHistoryPage />);
    expect(await screen.findByText('No referrals yet.')).toBeInTheDocument();
    expect(screen.getByText('No member has a referral code yet.')).toBeInTheDocument();
  });
});

describe('TopReferrersCard', () => {
  it('ranks by people brought in, naming a member by email or id when no name is on file', () => {
    renderWithProviders(
      <TopReferrersCard
        loading={false}
        rows={[
          makeTopReferrer(),
          makeTopReferrer({ user_id: 'u-2', name: '', email: 'meera@duncit.com', code: 'DUN-MEERA2', joined: 4, converted: 1, coins: 50 }),
          makeTopReferrer({ user_id: 'u-3', name: '', email: '', code: '', joined: 2, converted: 0, coins: 0 }),
        ]}
      />,
    );
    expect(screen.getByText('1. Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('2. meera@duncit.com')).toBeInTheDocument();
    expect(screen.getByText('3. u-3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'DUN-MEERA2 brought in 4' })).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByRole('progressbar', { name: 'brought in 2' })).toHaveAttribute('aria-valuenow', '25');
    // Only the two members holding a code show one.
    expect(screen.getByText('DUN-ASHA01')).toBeInTheDocument();
    expect(screen.getByText('DUN-MEERA2')).toBeInTheDocument();
  });

  it('spins while the ranking loads', () => {
    renderWithProviders(<TopReferrersCard loading rows={[]} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('Nobody has signed up with a referral code yet.')).not.toBeInTheDocument();
  });
});
