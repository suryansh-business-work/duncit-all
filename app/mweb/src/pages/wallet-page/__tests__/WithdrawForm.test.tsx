/**
 * The wallet's withdraw dialog: money goes only to a verified account, picked
 * from `myPayoutAccounts`, and "Change account" sends the person to the ₹1 check.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { InMemoryCache } from '@apollo/client';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import { MY_PAYOUT_ACCOUNTS, REQUEST_WITHDRAWAL } from '../queries';
import WithdrawForm from '../withdraw/withdraw.form';

const h = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock('react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => h.navigate }));

const UPI = { id: 'USER:1', source: 'USER', label: 'Asha K', payout_method: 'UPI', account_holder_name: 'Asha K', destination_masked: 'as***@okicici' };
const BANK = { id: 'HOST:2', source: 'HOST', label: '', payout_method: 'NEFT', account_holder_name: 'Asha Host', destination_masked: 'XXXX9012 · HDFC0001234' };

const accounts = (list: object[]): MockedResponse => ({
  request: { query: MY_PAYOUT_ACCOUNTS },
  result: { data: { myPayoutAccounts: list } },
});

function renderForm(mocks: MockedResponse[], over: Partial<Parameters<typeof WithdrawForm>[0]> = {}) {
  const props = { open: true, maxAmount: 5000, minAmount: 1000, currency: '₹', onClose: vi.fn(), onDone: vi.fn(), ...over };
  render(
    <MockedProvider mocks={mocks}>
      <WithdrawForm {...props} />
    </MockedProvider>
  );
  return props;
}

beforeEach(() => h.navigate.mockReset());

describe('WithdrawForm', () => {
  it('starts on the first verified account and sends its id and method', async () => {
    const request = vi.fn(() => ({ data: { requestWithdrawal: { id: 'w1', status: 'PENDING' } } }));
    const props = renderForm([
      accounts([BANK, UPI]),
      { request: { query: REQUEST_WITHDRAWAL, variables: { input: { amount: 1500, payout_method: 'NEFT', account_id: 'HOST:2' } } }, result: request },
    ]);
    const picker = await screen.findByTestId('withdraw-account');
    expect(picker).toHaveTextContent('Asha Host · XXXX9012 · HDFC0001234');
    fireEvent.change(screen.getByTestId('withdraw-amount-input'), { target: { value: '1500' } });
    fireEvent.click(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(props.onDone).toHaveBeenCalled());
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('pays the account the person picks instead', async () => {
    const request = vi.fn(() => ({ data: { requestWithdrawal: { id: 'w1', status: 'PENDING' } } }));
    const props = renderForm([
      accounts([BANK, UPI]),
      { request: { query: REQUEST_WITHDRAWAL, variables: { input: { amount: 2000, payout_method: 'UPI', account_id: 'USER:1' } } }, result: request },
    ]);
    const picker = await screen.findByTestId('withdraw-account');
    fireEvent.mouseDown(within(picker).getByRole('combobox'));
    fireEvent.click(await screen.findByTestId('withdraw-account-USER:1'));
    fireEvent.change(screen.getByTestId('withdraw-amount-input'), { target: { value: '2000' } });
    fireEvent.click(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(props.onDone).toHaveBeenCalled());
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('refuses an amount under the floor without calling the server', async () => {
    const props = renderForm([accounts([UPI])]);
    await screen.findByTestId('withdraw-account');
    fireEvent.change(screen.getByTestId('withdraw-amount-input'), { target: { value: '500' } });
    fireEvent.click(screen.getByTestId('withdraw-submit'));
    expect(await screen.findByText(fallbackT('withdraw.minimumAmount', { vars: { min: 1000 } }))).toBeInTheDocument();
    expect(props.onDone).not.toHaveBeenCalled();
  });

  it("shows the server's refusal and keeps the dialog open", async () => {
    const props = renderForm([
      accounts([UPI]),
      {
        request: { query: REQUEST_WITHDRAWAL, variables: { input: { amount: 1500, payout_method: 'UPI', account_id: 'USER:1' } } },
        result: { errors: [{ message: 'Verify this account with the ₹1 bank check before withdrawing to it.' } as never] },
      },
    ]);
    await screen.findByTestId('withdraw-account');
    fireEvent.change(screen.getByTestId('withdraw-amount-input'), { target: { value: '1500' } });
    fireEvent.click(screen.getByTestId('withdraw-submit'));
    expect(await screen.findByTestId('withdraw-error')).toHaveTextContent('₹1 bank check');
    expect(props.onDone).not.toHaveBeenCalled();
  });

  it('with no verified account, says so, blocks the request and offers the ₹1 check', async () => {
    const props = renderForm([accounts([])]);
    expect(await screen.findByTestId('withdraw-no-account')).toHaveTextContent(fallbackT('withdraw.account.none'));
    expect(screen.getByTestId('withdraw-submit')).toBeDisabled();
    const verify = screen.getByTestId('withdraw-change-account');
    expect(verify).toHaveTextContent(fallbackT('withdraw.account.verify'));
    fireEvent.click(verify);
    expect(props.onClose).toHaveBeenCalled();
    expect(h.navigate).toHaveBeenCalledWith('/verification');
  });

  it('"Change account" goes to Verification', async () => {
    renderForm([accounts([UPI])]);
    await screen.findByTestId('withdraw-account');
    const change = screen.getByTestId('withdraw-change-account');
    expect(change).toHaveTextContent(fallbackT('withdraw.account.change'));
    fireEvent.click(change);
    expect(h.navigate).toHaveBeenCalledWith('/verification');
  });

  it('asks for a fresh pick when the picked account left the list, and sends nothing', async () => {
    const cache = new InMemoryCache();
    const request = vi.fn();
    const props = { open: true, maxAmount: 5000, minAmount: 0, currency: '₹', onClose: vi.fn(), onDone: vi.fn() };
    render(
      <MockedProvider cache={cache} mocks={[accounts([UPI, BANK]), { request: { query: REQUEST_WITHDRAWAL, variables: () => true }, result: request }]}>
        <WithdrawForm {...props} />
      </MockedProvider>
    );
    const picker = await screen.findByTestId('withdraw-account');
    fireEvent.mouseDown(within(picker).getByRole('combobox'));
    fireEvent.click(await screen.findByTestId('withdraw-account-HOST:2'));
    act(() => cache.writeQuery({ query: MY_PAYOUT_ACCOUNTS, data: { myPayoutAccounts: [UPI] } }));
    await waitFor(() => expect(screen.queryByTestId('withdraw-account-HOST:2')).not.toBeInTheDocument());
    fireEvent.change(screen.getByTestId('withdraw-amount-input'), { target: { value: '100' } });
    fireEvent.click(screen.getByTestId('withdraw-submit'));
    expect(await screen.findByText(fallbackT('withdraw.chooseAccount'))).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
    expect(props.onDone).not.toHaveBeenCalled();
  });

  it('shows no floor hint when there is no minimum', async () => {
    renderForm([accounts([UPI])], { minAmount: 0 });
    const amount = await screen.findByTestId('withdraw-amount');
    // MUI renders no helper line at all when there is neither an error nor a hint.
    expect(amount.querySelector('.MuiFormHelperText-root')).toBeNull();
    expect(within(await screen.findByTestId('withdraw-account')).getByText(fallbackT('withdraw.account.hint'))).toBeInTheDocument();
  });

  it('shows why the accounts could not be loaded', async () => {
    renderForm([{ request: { query: MY_PAYOUT_ACCOUNTS }, error: new Error('Network down') }]);
    expect(await screen.findByTestId('withdraw-accounts-error')).toHaveTextContent('Network down');
    expect(screen.queryByTestId('withdraw-no-account')).not.toBeInTheDocument();
  });
});
