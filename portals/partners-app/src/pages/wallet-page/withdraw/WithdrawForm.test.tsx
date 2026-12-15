import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ApolloClient } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { MY_PAYOUT_ACCOUNTS } from '../queries';
import { WithdrawForm } from './index';
import { renderWithProviders } from '../../../__tests__/render';
import { scriptedLink, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../../__tests__/groupC-link';

afterEach(cleanup);

const UPI = { __typename: 'MyPayoutAccount', id: 'USER:1', label: '', payout_method: 'UPI', account_holder_name: 'Asha Rao', destination_masked: 'as***@okaxis' };
const VENUE = { __typename: 'MyPayoutAccount', id: 'VENUE:2', label: 'Cafe Lumen', payout_method: 'NEFT', account_holder_name: 'Lumen LLP', destination_masked: 'XXXX9012 · HDFC0001234' };
const accounts = (...list: object[]) => ({ PartnerMyPayoutAccounts: { myPayoutAccounts: list } });

const mount = (answers: Record<string, ScriptedAnswer> = accounts(UPI), sent: SentOperation[] = [], minAmount = 0) => {
  const onClose = vi.fn();
  const onDone = vi.fn();
  renderWithProviders(<WithdrawForm open maxAmount={500} minAmount={minAmount} currency="₹" onClose={onClose} onDone={onDone} />, {
    link: scriptedLink({ RequestWithdrawal: { requestWithdrawal: { __typename: 'WalletWithdrawal', id: 'w1', status: 'PENDING' } }, ...answers }, sent),
  });
  return { onClose, onDone };
};
const sentWithdrawal = (sent: SentOperation[]) => sent.find((op) => op.name === 'RequestWithdrawal')?.variables;

describe('WithdrawForm', () => {
  it('states the ceiling in the amount label', () => {
    mount();
    expect(screen.getByLabelText(/Amount \(max ₹500\.00\)/)).toBeTruthy();
  });

  it('starts on the first verified account and sends its id and method', async () => {
    const sent: SentOperation[] = [];
    const { onDone } = mount(accounts(VENUE, UPI), sent);
    expect((await screen.findByRole('combobox', { name: 'Pay to' })).textContent).toBe('Cafe Lumen · XXXX9012 · HDFC0001234');
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(sentWithdrawal(sent)).toEqual({ input: { amount: 250, payout_method: 'NEFT', account_id: 'VENUE:2' } });
  });

  it('pays the account the partner picks instead', async () => {
    const sent: SentOperation[] = [];
    const { onDone } = mount(accounts(VENUE, UPI), sent);
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Pay to' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Asha Rao · as***@okaxis' }));
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(sentWithdrawal(sent)).toEqual({ input: { amount: 100, payout_method: 'UPI', account_id: 'USER:1' } });
  });

  it('with no verified account, says so, blocks the request and offers the ₹1 check on Verification', async () => {
    const { onClose } = mount(accounts());
    expect(await screen.findByText('Verify a bank account or UPI ID with the ₹1 check before you withdraw.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Request withdrawal' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Verify an account' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location').textContent).toBe('/verification');
  });

  it('"Change account" goes to Verification', async () => {
    mount();
    await screen.findByRole('combobox', { name: 'Pay to' });
    fireEvent.click(screen.getByRole('button', { name: 'Change account' }));
    expect(screen.getByTestId('location').textContent).toBe('/verification');
  });

  it('shows a spinner while the accounts load, and why they could not be loaded', async () => {
    mount({ PartnerMyPayoutAccounts: STAY_PENDING });
    expect(screen.getByTestId('withdraw-accounts-loading')).toBeTruthy();
    cleanup();
    mount({ PartnerMyPayoutAccounts: new Error('Network down') });
    expect((await screen.findByTestId('withdraw-accounts-error')).textContent).toBe('Network down');
    expect(screen.queryByTestId('withdraw-no-account')).toBeNull();
  });

  it('keeps the dialog open and shows why the server refused the withdrawal', async () => {
    const { onDone } = mount({ ...accounts(UPI), RequestWithdrawal: new Error('A withdrawal is already pending') });
    await screen.findByRole('combobox', { name: 'Pay to' });
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));
    expect(await screen.findByText('A withdrawal is already pending')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('refuses an amount below the role’s minimum', async () => {
    const sent: SentOperation[] = [];
    mount(accounts(UPI), sent, 200);
    await screen.findByRole('combobox', { name: 'Pay to' });
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));
    await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByText(/200/).length).toBeGreaterThan(0));
    expect(sentWithdrawal(sent)).toBeUndefined();
  });

  it('asks for a fresh pick when the picked account left the refreshed list, and sends nothing', async () => {
    const sent: SentOperation[] = [];
    let client: ApolloClient | undefined;
    function GrabClient() {
      client = useApolloClient();
      return null;
    }
    renderWithProviders(
      <>
        <WithdrawForm open maxAmount={500} minAmount={0} currency="₹" onClose={vi.fn()} onDone={vi.fn()} />
        <GrabClient />
      </>,
      { link: scriptedLink({ ...accounts(UPI, VENUE), RequestWithdrawal: { requestWithdrawal: { id: 'w1' } } }, sent) },
    );
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Pay to' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Cafe Lumen · XXXX9012 · HDFC0001234' }));
    // Another tab removed the venue account; the list refreshes under the open dialog.
    act(() => client?.cache.writeQuery({ query: MY_PAYOUT_ACCOUNTS, data: { myPayoutAccounts: [UPI] } }));
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Pay to' }).textContent).not.toContain('Cafe Lumen'));
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Request withdrawal' }));
    expect(await screen.findByText('Choose the account to be paid')).toBeTruthy();
    expect(sentWithdrawal(sent)).toBeUndefined();
  });

  it('closes from Cancel', () => {
    const { onClose } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
