import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { formatMoney } from '@duncit/utils';
import { renderWithProviders } from '../testkit';
import AisensyWalletCard from '../../src/aisensy-wallet/AisensyWalletCard';
import { wallet, walletMock } from './fixtures';

const m = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notifyError: m.error }));

const rupees = (value: number) => formatMoney(value, { symbol: '₹', decimals: 2 });
const fact = (label: string) => within(screen.getByTestId('wallet-facts')).getByText(label).closest('div');

beforeEach(() => m.error.mockReset());

describe('AisensyWalletCard', () => {
  it('shows the balance and what AiSensy says of the number: its tier, quality, daily limit, plan and users', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet())] });
    expect(await screen.findByTestId('wallet-balance')).toHaveTextContent(rupees(1250.5));
    expect(fact('Messaging tier')).toHaveTextContent('TIER_2');
    expect(fact('Quality')).toHaveTextContent('High');
    expect(fact('Number')).toHaveTextContent('Duncit · 919800000001');
    expect(fact('Status')).toHaveTextContent('CONNECTED');
    expect(fact('AiSensy plan')).toHaveTextContent('Pro');
    expect(fact('Renews on')).toHaveTextContent('monthly');
    expect(fact('Active users this month')).toHaveTextContent('12 of 50');
    expect(screen.getByText('2,000')).toBeInTheDocument();
    expect(screen.getByText(/^Checked /)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('marks what AiSensy left blank, says a limit that is not a number in words, and shows users with no quota as a count', async () => {
    const blank = wallet({ name: '', number: '', status: '', quality: '', tier: '', plan: '', plan_renews_on: '', active_users_quota: 0, daily_limit: null, daily_limit_state: 'UNLIMITED' });
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(blank)] });
    await screen.findByTestId('wallet-facts');
    for (const label of ['Number', 'Status', 'Quality', 'Messaging tier', 'AiSensy plan', 'Renews on']) expect(fact(label)).toHaveTextContent('—');
    expect(fact('Active users this month')).toHaveTextContent('12');
    expect(fact('Active users this month')).not.toHaveTextContent('of');
    expect(screen.getByText('Unlimited')).toBeInTheDocument();
  });

  it.each([
    ['NOT_SET', 'Not set'],
    ['UNKNOWN', 'Unknown'],
  ])('names a %s daily limit', async (state, words) => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet({ daily_limit: null, daily_limit_state: state }))] });
    await screen.findByTestId('wallet-facts');
    expect(screen.getByText(words)).toBeInTheDocument();
  });

  it('shows a renewal that is a date in the admin’s format, and a quality it does not know as AiSensy wrote it', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet({ plan_renews_on: '2026-12-31', quality: 'PURPLE' }))] });
    await screen.findByTestId('wallet-facts');
    expect(fact('Renews on')).not.toHaveTextContent('2026-12-31');
    expect(fact('Renews on')).toHaveTextContent(/31/);
    expect(fact('Quality')).toHaveTextContent('PURPLE');
  });

  it('warns when the wallet is low and when WhatsApp rates the number’s quality as low', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet({ low: true, quality: 'red', balance: -20 }))] });
    expect(await screen.findByTestId('wallet-balance')).toHaveTextContent(`-${rupees(20)}`);
    expect(screen.getByText(`The wallet is at or below ${rupees(500)}. Add credit in AiSensy.`)).toBeInTheDocument();
    expect(screen.getByText(/rates this number’s quality as low/)).toBeInTheDocument();
    expect(fact('Quality')).toHaveTextContent('Low');
  });

  it('says where to add the AiSensy keys when they are missing, with no balance', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet({ configured: false, error: 'NOT_CONFIGURED' }))] });
    expect(await screen.findByText(/add the AiSensy Project ID and Project API Key in the Tech portal/)).toBeInTheDocument();
    expect(screen.queryByTestId('wallet-balance')).not.toBeInTheDocument();
  });

  it('passes on what AiSensy said when it could not be read', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet({ error: 'Invalid API key' }))] });
    expect(await screen.findByText('The wallet could not be read. AiSensy says: Invalid API key')).toBeInTheDocument();
    expect(screen.queryByTestId('wallet-facts')).not.toBeInTheDocument();
  });

  it('shows the error in place of the wallet when the server refuses the read', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet(), false, 'Not allowed')] });
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByTestId('wallet-balance')).not.toBeInTheDocument();
  });

  it('reads the wallet from AiSensy again on Refresh', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet()), walletMock(wallet({ balance: 900 }), true)] });
    await screen.findByTestId('wallet-balance');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh wallet' }));
    await waitFor(() => expect(screen.getByTestId('wallet-balance')).toHaveTextContent(rupees(900)));
    expect(m.error).not.toHaveBeenCalled();
  });

  it('says so in a toast when Refresh fails', async () => {
    renderWithProviders(<AisensyWalletCard symbol="₹" />, { mocks: [walletMock(wallet()), walletMock(wallet(), true, 'AiSensy is down')] });
    await screen.findByTestId('wallet-balance');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh wallet' }));
    await waitFor(() => expect(m.error).toHaveBeenCalledWith('AiSensy is down'));
  });
});
