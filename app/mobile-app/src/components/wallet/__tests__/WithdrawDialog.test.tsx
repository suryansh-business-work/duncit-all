import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { WithdrawDialog } from '@/components/wallet/WithdrawDialog';
import { MyPayoutAccountsDocument, RequestWithdrawalDocument } from '@/graphql/wallet';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
const mockRequest = graphqlRequest as jest.Mock;

const UPI = {
  id: 'USER:1',
  label: '',
  payout_method: 'UPI',
  account_holder_name: 'Asha K',
  destination_masked: 'as***@okicici',
};
const BANK = {
  id: 'HOST:2',
  label: 'Studio',
  payout_method: 'NEFT',
  account_holder_name: 'Asha Host',
  destination_masked: 'XXXX9012 · HDFC0001234',
};

const props = {
  open: true,
  maxAmount: 1000,
  minAmount: 0,
  currency: '₹',
  onClose: jest.fn(),
  onDone: jest.fn(),
};

/** Answers the accounts query with `list`; the withdrawal with `withdraw`. */
function serve(
  list: object[] | Error,
  withdraw: () => Promise<unknown> = () =>
    Promise.resolve({ requestWithdrawal: { id: 'w1', status: 'PENDING' } }),
) {
  mockRequest.mockImplementation((doc: unknown) => {
    if (doc === MyPayoutAccountsDocument)
      return list instanceof Error
        ? Promise.reject(list)
        : Promise.resolve({ myPayoutAccounts: list });
    if (doc === RequestWithdrawalDocument) return withdraw();
    return Promise.reject(new Error('unexpected document'));
  });
}
const withdrawCalls = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === RequestWithdrawalDocument);

beforeEach(() => jest.clearAllMocks());

describe('WithdrawDialog', () => {
  it('starts on the first verified account and sends its id and method', async () => {
    serve([BANK, UPI]);
    const onDone = jest.fn();
    renderWithProviders(<WithdrawDialog {...props} onDone={onDone} />);
    expect(await screen.findByTestId('withdraw-account-HOST:2')).toHaveProp('aria-checked', true);
    expect(screen.getByText('Studio · XXXX9012 · HDFC0001234')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-amount'), '500');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(withdrawCalls()).toEqual([
      [
        RequestWithdrawalDocument,
        { input: { amount: 500, payout_method: 'NEFT', account_id: 'HOST:2' } },
        { auth: true },
      ],
    ]);
  });

  it('pays the account the person picks instead', async () => {
    serve([BANK, UPI]);
    renderWithProviders(<WithdrawDialog {...props} />);
    fireEvent.press(await screen.findByTestId('withdraw-account-USER:1'));
    expect(screen.getByTestId('withdraw-account-USER:1')).toHaveProp('aria-checked', true);
    expect(screen.getByText('Asha K · as***@okicici')).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-amount'), '200');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(withdrawCalls()).toHaveLength(1));
    expect(withdrawCalls()[0][1]).toEqual({
      input: { amount: 200, payout_method: 'UPI', account_id: 'USER:1' },
    });
  });

  it('blocks an empty amount and an over-balance amount without sending', async () => {
    serve([UPI]);
    renderWithProviders(<WithdrawDialog {...props} />);
    await screen.findByTestId('withdraw-account-USER:1');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(screen.getByTestId('amount-error')).toBeOnTheScreen());
    fireEvent.changeText(screen.getByTestId('field-amount'), '5000');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(screen.getByTestId('amount-error')).toBeOnTheScreen());
    expect(withdrawCalls()).toHaveLength(0);
  });

  it('with no verified account, says so, refuses the request and offers the ₹1 check', async () => {
    serve([]);
    const onClose = jest.fn();
    renderWithProviders(<WithdrawDialog {...props} onClose={onClose} />);
    expect(
      await screen.findByText(
        'Verify a bank account or UPI ID with the ₹1 check before you withdraw.',
      ),
    ).toBeOnTheScreen();
    fireEvent.changeText(screen.getByTestId('field-amount'), '500');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    expect(await screen.findByTestId('account_id-error')).toBeOnTheScreen();
    expect(withdrawCalls()).toHaveLength(0);
    fireEvent.press(screen.getByTestId('withdraw-change-account'));
    expect(onClose).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('Verification');
  });

  it('shows why the accounts could not be loaded, or its own words for a bare failure', async () => {
    serve(new Error('Network down'));
    const view = renderWithProviders(<WithdrawDialog {...props} />);
    expect(await screen.findByText('Network down')).toBeOnTheScreen();
    expect(screen.queryByTestId('withdraw-no-account')).toBeNull();
    view.unmount();
    mockRequest.mockImplementation(() => Promise.reject('nope'));
    renderWithProviders(<WithdrawDialog {...props} />);
    expect(await screen.findByTestId('withdraw-accounts-error')).toHaveTextContent(
      'Could not request the withdrawal',
    );
  });

  it("shows the server's refusal and a non-Error rejection, keeping the dialog open", async () => {
    const answers = [
      Promise.reject(
        new Error('Verify this account with the ₹1 bank check before withdrawing to it.'),
      ),
      Promise.reject('nope'),
    ];
    answers.forEach((p) => p.catch(() => undefined));
    let n = 0;
    serve([UPI], () => answers[n++] ?? Promise.reject(new Error('unexpected call')));
    const onDone = jest.fn();
    renderWithProviders(<WithdrawDialog {...props} onDone={onDone} />);
    await screen.findByTestId('withdraw-account-USER:1');
    fireEvent.changeText(screen.getByTestId('field-amount'), '500');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    expect(
      await screen.findByText(
        'Verify this account with the ₹1 bank check before withdrawing to it.',
      ),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    expect(await screen.findByText('Could not request the withdrawal')).toBeOnTheScreen();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('asks for a fresh pick when the picked account left the list on reopening', async () => {
    serve([UPI, BANK]);
    const view = renderWithProviders(<WithdrawDialog {...props} />);
    fireEvent.press(await screen.findByTestId('withdraw-account-HOST:2'));
    serve([UPI]);
    await act(async () => view.rerender(<WithdrawDialog {...props} open={false} />));
    await act(async () => view.rerender(<WithdrawDialog {...props} />));
    expect(screen.queryByTestId('withdraw-account-HOST:2')).toBeNull();
    expect(screen.getByTestId('withdraw-account-USER:1')).toHaveProp('aria-checked', true);
  });

  it('refuses a pick made from the old list once the reloaded list no longer has it', async () => {
    serve([UPI, BANK]);
    const view = renderWithProviders(<WithdrawDialog {...props} />);
    await screen.findByTestId('withdraw-account-HOST:2');
    view.rerender(<WithdrawDialog {...props} open={false} />);
    let answer!: (value: unknown) => void;
    mockRequest.mockImplementation((doc: unknown) =>
      doc === MyPayoutAccountsDocument
        ? new Promise((r) => (answer = r))
        : Promise.resolve({ requestWithdrawal: { id: 'w1' } }),
    );
    view.rerender(<WithdrawDialog {...props} />);
    // The old rows stay up while the list reloads; the person taps one the server has since dropped.
    fireEvent.press(screen.getByTestId('withdraw-account-HOST:2'));
    await act(async () => answer({ myPayoutAccounts: [UPI] }));
    fireEvent.changeText(screen.getByTestId('field-amount'), '500');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    expect(await screen.findByTestId('account_id-error')).toHaveTextContent(
      'Choose the account to be paid',
    );
    expect(withdrawCalls()).toHaveLength(0);
  });

  it('shows the floor next to the ceiling when a minimum applies', async () => {
    serve([UPI]);
    renderWithProviders(<WithdrawDialog {...props} minAmount={300} />);
    await screen.findByTestId('withdraw-account-USER:1');
    expect(screen.getByText(/Minimum withdrawal ₹300/)).toBeOnTheScreen();
    expect(screen.getByText(/Amount \(max ₹1000\.00\)/)).toBeOnTheScreen();
    expect(screen.getByText('Withdraw from wallet')).toBeOnTheScreen();
  });

  it('locks while requesting: neither cancel nor change account leaves mid-request', async () => {
    let resolve!: (value: unknown) => void;
    serve([UPI], () => new Promise((r) => (resolve = r)));
    const onClose = jest.fn();
    renderWithProviders(<WithdrawDialog {...props} onClose={onClose} />);
    await screen.findByTestId('withdraw-account-USER:1');
    fireEvent.changeText(screen.getByTestId('field-amount'), '500');
    fireEvent.press(screen.getByTestId('withdraw-submit'));
    await waitFor(() => expect(screen.getByText('Requesting…')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('withdraw-cancel'));
    fireEvent.press(screen.getByTestId('withdraw-change-account'));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    await act(async () => resolve({ requestWithdrawal: { id: 'w1', status: 'PENDING' } }));
  });

  it('cancels via the cancel button, and "Change account" goes to Verification', async () => {
    serve([UPI]);
    const onClose = jest.fn();
    renderWithProviders(<WithdrawDialog {...props} onClose={onClose} />);
    await screen.findByTestId('withdraw-account-USER:1');
    expect(screen.getByTestId('withdraw-change-account')).toHaveTextContent('Change account');
    fireEvent.press(screen.getByTestId('withdraw-cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('withdraw-change-account'));
    expect(mockNavigate).toHaveBeenCalledWith('Verification');
  });
});
