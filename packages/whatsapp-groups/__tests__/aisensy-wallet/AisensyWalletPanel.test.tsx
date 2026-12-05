import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { formatMoney } from '@duncit/utils';
import { renderWithProviders } from '../testkit';
import { columnValue } from '../table-stub';
import AisensyWalletPanel from '../../src/aisensy-wallet/AisensyWalletPanel';
import AisensyObservedRatesCard from '../../src/aisensy-wallet/AisensyObservedRatesCard';
import { billsMock, SAVED, savedRatesMock, wallet, walletMock } from './fixtures';

vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../table-stub')).StubTable }));

const rupees = (value: number) => formatMoney(value, { symbol: '₹', decimals: 2 });
const MARKETING = { category: 'MARKETING', messages: 1000, spent: 1100, per_message: 1.1 };
const UTILITY = { category: 'UTILITY', messages: 200, spent: 20, per_message: 0.1 };
const SERVICE = { category: 'SERVICE', messages: 5, spent: 0, per_message: 0 };
const UNNAMED = { category: '', messages: 3, spent: 3, per_message: 1 };

const readBills = () => fireEvent.click(screen.getByRole('button', { name: 'Read the bills' }));
const pickWindow = (name: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /Window/ }));
  fireEvent.click(within(screen.getByRole('listbox')).getByText(name));
};

describe('AisensyWalletPanel', () => {
  it('shows the wallet in the saved symbol, then the bills card, once the saved rates are in', async () => {
    renderWithProviders(<AisensyWalletPanel />, { mocks: [savedRatesMock(), walletMock(wallet())] });
    expect(screen.getByRole('status')).toBeInTheDocument();
    const panel = await screen.findByTestId('aisensy-wallet-panel');
    expect(await within(panel).findByTestId('wallet-balance')).toHaveTextContent(rupees(1250.5));
    expect(within(panel).getByText('Latest rates from AiSensy’s bills')).toBeInTheDocument();
    // Read only here: the rates are applied from Marketing.
    expect(within(panel).queryByRole('button', { name: 'Apply these rates' })).not.toBeInTheDocument();
  });

  it('says the rates could not be loaded, and shows nothing else, when the server refuses them', async () => {
    renderWithProviders(<AisensyWalletPanel />, { mocks: [savedRatesMock('Not for this seat')] });
    expect(await screen.findByText('Not for this seat')).toBeInTheDocument();
    expect(screen.queryByTestId('aisensy-wallet-panel')).not.toBeInTheDocument();
  });
});

describe('AisensyObservedRatesCard', () => {
  it('reads nothing until asked, then what each kind of message was billed at, beside the saved rate and how far it moved', async () => {
    renderWithProviders(<AisensyObservedRatesCard rates={SAVED} />, { mocks: [billsMock(30, [MARKETING, UTILITY, SERVICE, UNNAMED])] });
    expect(screen.queryByTestId('row-MARKETING')).not.toBeInTheDocument();
    readBills();
    expect(await screen.findByTestId('row-MARKETING')).toBeInTheDocument();
    expect(columnValue('category', MARKETING)).toBe('Marketing');
    expect(columnValue('category', { ...UTILITY, category: 'utility' })).toBe('Utility');
    expect(columnValue('category', { ...UTILITY, category: 'WHATEVER' })).toBe('WHATEVER');
    expect(columnValue('category', UNNAMED)).toBe('Not known');
    expect(columnValue('messages', MARKETING)).toBe('1,000');
    expect(columnValue('spent', MARKETING)).toBe(rupees(1100));
    expect(columnValue('per_message', MARKETING)).toBe('₹1.10');
    // Saved: 0.80 a message plus the 0.20 fee.
    expect(columnValue('saved', MARKETING)).toBe('₹1.00');
    expect(columnValue('drift', MARKETING)).toBe('+10%');
    expect(columnValue('saved', UTILITY)).toBe('₹0.32');
    expect(columnValue('drift', UTILITY)).toBe('-68.8%');
    // A free kind stays free, so there is nothing to hold its bill against.
    expect(columnValue('saved', SERVICE)).toBe('₹0.00');
    expect(columnValue('drift', SERVICE)).toBe('—');
    expect(columnValue('saved', UNNAMED)).toBe('—');
    expect(columnValue('drift', UNNAMED)).toBe('—');
  });

  it('says when AiSensy billed nothing in the window', async () => {
    renderWithProviders(<AisensyObservedRatesCard rates={SAVED} />, { mocks: [billsMock(7, [])] });
    pickWindow('Last 7 days');
    readBills();
    expect(await screen.findByText('AiSensy billed nothing in this time.')).toBeInTheDocument();
  });

  it('shows why the bills could not be read', async () => {
    renderWithProviders(<AisensyObservedRatesCard rates={SAVED} />, { mocks: [billsMock(30, [], 'AiSensy timed out')] });
    readBills();
    expect(await screen.findByText('AiSensy timed out')).toBeInTheDocument();
  });

  it('shows that it is reading, and hides bills read for another window once the window changes', async () => {
    renderWithProviders(<AisensyObservedRatesCard rates={SAVED} />, { mocks: [billsMock(30, [MARKETING])] });
    readBills();
    expect(screen.getByLabelText('Reading AiSensy’s bills. This can take a minute.')).toBeInTheDocument();
    expect(await screen.findByTestId('row-MARKETING')).toBeInTheDocument();
    pickWindow('Last 90 days');
    expect(screen.queryByTestId('row-MARKETING')).not.toBeInTheDocument();
  });
  it('hands the bills it read, and their window, to what the console offers beside Read the bills', async () => {
    const actions = vi.fn(({ rows, days }: { rows: readonly unknown[]; days: number }) => <button type="button">{`Apply ${rows.length} for ${days}`}</button>);
    renderWithProviders(<AisensyObservedRatesCard rates={SAVED} actions={actions} />, { mocks: [billsMock(7, [MARKETING, UTILITY])] });
    expect(screen.queryByRole('button', { name: /^Apply/ })).not.toBeInTheDocument();
    pickWindow('Last 7 days');
    readBills();
    expect(await screen.findByRole('button', { name: 'Apply 2 for 7' })).toBeInTheDocument();
    expect(actions).toHaveBeenLastCalledWith({ rows: [expect.objectContaining(MARKETING), expect.objectContaining(UTILITY)], days: 7 });
  });

  it('offers nothing beside Read the bills when the read failed', async () => {
    const actions = vi.fn(() => <button type="button">Apply</button>);
    renderWithProviders(<AisensyObservedRatesCard rates={SAVED} actions={actions} />, { mocks: [billsMock(30, [], 'AiSensy timed out')] });
    readBills();
    expect(await screen.findByText('AiSensy timed out')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
    expect(actions).not.toHaveBeenCalled();
  });
});
