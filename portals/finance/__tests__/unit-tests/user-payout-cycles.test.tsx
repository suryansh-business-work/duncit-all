import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UserPayoutCyclesPage } from '../../src/pages/finance';
import { metaCapturingClient } from '../../src/pages/finance/user-payout-cycles-page/meta-client';
import PayoutSetupAlert from '../../src/pages/finance/user-payout-cycles-page/PayoutSetupAlert';
import { bankStatusLabel, cycleCell, cycleOptions } from '../../src/pages/finance/user-payout-cycles-page/options';
import { renderWithProviders } from '../testkit';
import { resetTableControls, tableControls } from './mocks/table';
import { notifySuccess } from './mocks/dialogs';
import { makeCycleRow, setCycleMock } from '../mocks/user-payout-cycles.mock';

const cellTexts = (field: string) => screen.getAllByTestId(`cell-${field}`).map((cell) => cell.textContent);

beforeEach(() => {
  resetTableControls();
  vi.mocked(notifySuccess).mockClear();
});

describe('UserPayoutCyclesPage', () => {
  it("lists each person's cycle — their own pick or Duncit's default — with the ₹1 check and masked account", async () => {
    tableControls.rows = [
      makeCycleRow(),
      makeCycleRow({
        user_id: 'u2',
        name: '',
        email: 'venue@duncit.com',
        phone: '',
        withdrawer_role: 'VENUE_OWNER',
        payout_mode: 'MONTH_END',
        payout_mode_choice: 'MONTH_END',
        payout_mode_reason: 'Venue asked for one payout a month',
        bank_verification: 'NOT_STARTED',
        bank_destination: '',
      }),
      makeCycleRow({ user_id: 'u3', name: '', email: '', phone: '' }),
    ];
    renderWithProviders(<UserPayoutCyclesPage />);
    expect(screen.getByRole('heading', { name: 'User Payout Cycles' })).toBeInTheDocument();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(cellTexts('name')).toEqual(['Asha Rao', 'venue@duncit.com', '—']);
    expect(cellTexts('email')).toEqual(['asha@duncit.com · +91 9876543210', 'venue@duncit.com', '—']);
    expect(cellTexts('withdrawer_role')).toEqual(['Host', 'Venue Owner', 'Host']);
    expect(cellTexts('payout_mode_choice')).toEqual(["Duncit's default (Weekly)", 'At month end', "Duncit's default (Weekly)"]);
    expect(cellTexts('balance')).toEqual(['₹2500.00', '₹2500.00', '₹2500.00']);
    expect(cellTexts('bank_verification')).toEqual(['Verified', 'Not verified', 'Verified']);
    expect(cellTexts('bank_destination')).toEqual(['as***@okicici', '—', 'as***@okicici']);
    expect(cellTexts('payout_mode_reason')).toEqual(['—', 'Venue asked for one payout a month', '—']);
    expect(screen.queryByTestId('payout-setup-missing')).toBeNull();
  });

  it('changes a cycle with a reason, closes the dialog and reloads the table', async () => {
    tableControls.rows = [makeCycleRow()];
    renderWithProviders(<UserPayoutCyclesPage />, {
      mocks: [setCycleMock({ user_id: 'u1', mode: 'IMMEDIATE', reason: 'Host is short of cash this month' })],
    });
    await screen.findByText('Asha Rao');
    fireEvent.click(screen.getByTestId('row-open'));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Paid' }));
    fireEvent.click(await screen.findByTestId('change-cycle-IMMEDIATE'));
    fireEvent.change(screen.getByTestId('change-cycle-reason'), { target: { value: '  Host is short of cash this month ' } });
    fireEvent.click(screen.getByTestId('change-cycle-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Payout cycle saved'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes the dialog from Cancel without saving', async () => {
    tableControls.rows = [makeCycleRow()];
    renderWithProviders(<UserPayoutCyclesPage />);
    await screen.findByText('Asha Rao');
    fireEvent.click(screen.getByTestId('row-open'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(notifySuccess).not.toHaveBeenCalled();
  });
});

describe('PayoutSetupAlert', () => {
  it('names what the Tech portal still lacks, and shows nothing once set up', () => {
    const { rerender } = render(<PayoutSetupAlert missing={['RAZORPAYX_ACCOUNT_NUMBER']} />);
    expect(screen.getByTestId('payout-setup-missing')).toHaveTextContent('RAZORPAYX_ACCOUNT_NUMBER');
    rerender(<PayoutSetupAlert missing={[]} />);
    expect(screen.queryByTestId('payout-setup-missing')).toBeNull();
  });
});

describe('metaCapturingClient', () => {
  it('passes the query through untouched and hands on the currency and missing setup', async () => {
    const answer = { data: { userPayoutCyclesTable: { currency_symbol: '$', setup_missing: ['RAZORPAY_KEYS'], rows: [], total: 0 } } };
    const inner = { query: vi.fn().mockResolvedValue(answer) };
    const onMeta = vi.fn();
    const options = { query: 'Q', variables: { query: { page: 1 } }, fetchPolicy: 'network-only' };
    expect(await metaCapturingClient(inner, onMeta).query(options)).toBe(answer);
    expect(inner.query).toHaveBeenCalledWith(options);
    expect(onMeta).toHaveBeenCalledWith({ currency: '$', setupMissing: ['RAZORPAY_KEYS'] });
  });

  it('lets a failed query fail without reporting anything', async () => {
    const onMeta = vi.fn();
    await expect(metaCapturingClient({ query: vi.fn().mockRejectedValue(new Error('down')) }, onMeta).query({ query: 'Q' })).rejects.toThrow('down');
    expect(onMeta).not.toHaveBeenCalled();
  });
});

describe('payout cycle options', () => {
  const t = (key: string, opts?: { vars?: Record<string, unknown> }) => (opts?.vars ? `${key}:${JSON.stringify(opts.vars)}` : key);

  it('filters only on a chosen cycle, and words the default with its cycle', () => {
    expect(cycleOptions(t).map((o) => o.value)).toEqual(['IMMEDIATE', 'WEEKLY', 'MONTH_END']);
    expect(cycleCell(t, null, 'MONTH_END')).toBe('withdraw.cycle.default:{"cycle":"withdraw.cycle.monthEnd"}');
    expect(cycleCell(t, 'WEEKLY', 'MONTH_END')).toBe('withdraw.cycle.weekly');
  });

  it('words every ₹1 check status, and reads an unknown one as not verified', () => {
    expect(['NOT_STARTED', 'PENDING', 'APPROVED', 'REJECTED', 'ODD'].map((s) => bankStatusLabel(t, s))).toEqual([
      'verification.recordCheck.notVerified',
      'verification.recordCheck.inProgress',
      'verification.recordCheck.verified',
      'verification.recordCheck.failed',
      'verification.recordCheck.notVerified',
    ]);
  });
});
