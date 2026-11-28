import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import BankAccountPage from '../../src/pages/bank-account';
import { CANCEL_MY_BANK_CHANGE, REQUEST_MY_BANK_CHANGE } from '../../src/pages/bank-account/queries';
import { renderWithProviders } from '../testkit';
import { makeBankAccount, makeBankChange, mutationMock, myBankAccountMock } from '../mocks';

vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));

const PROOF = 'https://ik.imagekit.io/duncit/hr-bank-proof/passbook.jpg';
const REQUEST_ID = '00000000-0000-4000-8000-0000000000d1';

vi.mock('@duncit/media-picker', () => ({
  SingleImageUploadField: ({ onChange, buttonLabel }: { onChange: (url: string) => void; buttonLabel: string }) => (
    <button type="button" onClick={() => onChange(PROOF)}>
      {buttonLabel}
    </button>
  ),
}));

const renderPage = (mocks: MockedResponse[]) => renderWithProviders(<BankAccountPage />, { mocks });

beforeEach(() => {
  vi.spyOn(crypto, 'randomUUID').mockReturnValue(REQUEST_ID);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('BankAccountPage', () => {
  it('says HR has not added me yet when there is no account record', async () => {
    renderPage([myBankAccountMock(null)]);
    expect(await screen.findByTestId('bank-no-record')).toHaveTextContent('Your salary account appears here once HR adds your employee record.');
    expect(screen.queryByTestId('bank-change-open')).not.toBeInTheDocument();
  });

  it('shows the current account masked, what HR has not filled in, and my earlier changes with HR’s notes', async () => {
    const declined = makeBankChange({ id: 'bc-0', status: 'REJECTED', decision_note: 'Proof unreadable', bank_name: null });
    const current = { account_holder_name: null, account_number_masked: '•••• 9012', ifsc: null, bank_name: null };
    renderPage([myBankAccountMock(makeBankAccount({ current, history: [declined] }))]);
    expect(await screen.findByText('•••• 9012')).toBeInTheDocument();
    // Holder, IFSC and bank are not on record yet.
    expect(screen.getAllByText('Not set')).toHaveLength(3);
    const history = screen.getByTestId('bank-history');
    expect(within(history).getByText('Declined')).toBeInTheDocument();
    expect(within(history).getByText(/Note from HR: Proof unreadable$/)).toBeInTheDocument();
  });

  it('says when HR has no account on record yet, and when the account can no longer be changed', async () => {
    renderPage([
      myBankAccountMock(
        makeBankAccount({
          can_request: false,
          current: { account_holder_name: null, account_number_masked: null, ifsc: null, bank_name: null },
        }),
      ),
    ]);
    expect(await screen.findByTestId('bank-no-account')).toBeInTheDocument();
    expect(screen.getByText('Your employment has ended, so the salary account can no longer be changed.')).toBeInTheDocument();
    expect(screen.getByTestId('bank-history-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('bank-change-open')).not.toBeInTheDocument();
  });

  it('asks HR for a new account, explaining nothing changes until HR approves', async () => {
    const input = {
      account_holder_name: 'Meera Nair',
      account_number: '00112233445566',
      ifsc: 'SBIN0004321',
      bank_name: null,
      proof_url: PROOF,
      note: null,
      client_request_id: REQUEST_ID,
    };
    const request = mutationMock(REQUEST_MY_BANK_CHANGE, { input }, { requestMyBankChange: { __typename: 'HrBankChangeRequest', id: 'bc-2', status: 'PENDING' } });
    renderPage([myBankAccountMock(makeBankAccount()), request.mock]);
    fireEvent.click(await screen.findByTestId('bank-change-open'));
    expect(await screen.findByText(/Nothing changes until HR approves it/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('bank-change-holder'), { target: { value: 'Meera Nair' } });
    fireEvent.change(screen.getByTestId('bank-change-number'), { target: { value: '00112233445566' } });
    fireEvent.change(screen.getByTestId('bank-change-confirm'), { target: { value: '00112233445566' } });
    fireEvent.change(screen.getByTestId('bank-change-ifsc'), { target: { value: 'sbin0004321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    fireEvent.click(screen.getByTestId('bank-change-submit'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Sent to HR for approval'));
    expect(request.answer).toHaveBeenCalledTimes(1);
  });

  it('withdraws a change still waiting for HR, after confirming', async () => {
    const pending = makeBankChange();
    const withdraw = mutationMock(CANCEL_MY_BANK_CHANGE, { id: 'bc-1' }, { cancelMyBankChange: { __typename: 'HrBankChangeRequest', id: 'bc-1', status: 'CANCELLED' } });
    renderPage([
      myBankAccountMock(makeBankAccount({ pending, history: [pending], can_request: false })),
      withdraw.mock,
    ]);
    const card = await screen.findByTestId('bank-pending');
    expect(within(card).getByText('•••• 4321')).toBeInTheDocument();
    // The waiting change is shown once, not again in the history below it.
    expect(screen.getByTestId('bank-history-empty')).toBeInTheDocument();
    expect(screen.queryByText('Your employment has ended, so the salary account can no longer be changed.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('bank-withdraw'));
    expect(await screen.findByText('Withdraw this change?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Change withdrawn'));
    expect(withdraw.answer).toHaveBeenCalledTimes(1);
  });

  it('keeps the confirmation open when the withdrawal is refused', async () => {
    const pending = makeBankChange();
    renderPage([
      myBankAccountMock(makeBankAccount({ pending, history: [], can_request: false })),
      { request: { query: CANCEL_MY_BANK_CHANGE, variables: { id: 'bc-1' } }, result: { errors: [{ message: 'HR already approved this change' }] } },
    ]);
    fireEvent.click(await screen.findByTestId('bank-withdraw'));
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('HR already approved this change'));
    expect(screen.getByText('Withdraw this change?')).toBeInTheDocument();
  });
});
