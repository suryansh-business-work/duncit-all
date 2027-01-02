/**
 * The bank card across the check's life: waiting on the bank (Check status),
 * a name the bank holds differently (waits for the team), confirmed (Change
 * account), and failed or new (the form).
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@duncit/ai-monitoring/mui', () => ({
  AiMonitoringChip: () => <span>AI Monitoring</span>,
}));

const { default: BankAccountCard } = await import('../src/mui/BankAccountCard');
const { CardSurfaceContext } = await import('../src/mui/appearance');
const { REFRESH_BANK_VERIFICATION, SUBMIT_BANK_VERIFICATION } = await import('../src/mui/queries');
type Verification = import('../src').Verification;

const imps = {
  payout_method: 'IMPS' as const,
  account_holder_name: 'Asha Rao',
  account_number: '••••9012',
  ifsc_code: 'HDFC0001234',
  upi_id: '',
};

const row = (over: Partial<Verification> = {}): Verification => ({
  type: 'BANK_ACCOUNT',
  status: 'NOT_SUBMITTED',
  document_url: null,
  reject_reason: null,
  address: null,
  ...over,
});

const refreshMock: MockedResponse = {
  request: { query: REFRESH_BANK_VERIFICATION },
  result: { data: { refreshBankVerification: { type: 'BANK_ACCOUNT', status: 'APPROVED', bank_check: { state: 'MATCHED' } } } },
};

function setup(item: Verification, mocks: MockedResponse[] = []) {
  const onChanged = vi.fn();
  const onError = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <BankAccountCard item={item} onChanged={onChanged} onError={onError} />
    </MockedProvider>,
  );
  return { onChanged, onError };
}

describe('BankAccountCard', () => {
  it('opens the form with the checks left on a first verification', () => {
    setup(row({ bank_attempts_left: 3 }));
    expect(screen.getByTestId('verification-bank-submit')).toBeInTheDocument();
    expect(screen.getByTestId('verification-bank-attempts')).toHaveTextContent('Checks left today: 3');
    expect(screen.queryByTestId('verification-bank-summary')).not.toBeInTheDocument();
    expect(screen.queryByTestId('verification-bank-note')).not.toBeInTheDocument();
  });

  it('offers Check status while the bank is answering, and refetches after it', async () => {
    const { onChanged, onError } = setup(row({ status: 'PENDING', bank: imps, bank_check: { state: 'IN_PROGRESS' } }), [refreshMock]);
    expect(screen.getByTestId('verification-bank-summary')).toHaveTextContent('Account on file: IMPS · ••••9012 · HDFC0001234');
    expect(screen.getByTestId('verification-bank-note')).toHaveTextContent('Your bank is confirming this account.');
    expect(screen.queryByTestId('verification-bank-submit')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('verification-bank-check-status'));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onError).not.toHaveBeenCalled();
  });

  it('passes a failed status check to the host', async () => {
    const { onChanged, onError } = setup(row({ status: 'PENDING', bank: imps, bank_check: { state: 'IN_PROGRESS' } }), [
      { ...refreshMock, error: new Error('Razorpay is unreachable') },
    ]);
    fireEvent.click(screen.getByTestId('verification-bank-check-status'));

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Razorpay is unreachable'));
    expect(onChanged).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('verification-bank-check-status')).toBeEnabled());
  });

  it('shows the name the bank holds when it differs, and waits for the team', () => {
    setup(row({ status: 'PENDING', bank: imps, bank_check: { state: 'MISMATCH', registered_name: 'A RAO' } }));
    expect(screen.getByTestId('verification-bank-registered-name')).toHaveTextContent('Name at the bank: A RAO');
    expect(screen.getByTestId('verification-bank-note')).toHaveTextContent('different name');
    expect(screen.queryByTestId('verification-bank-check-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('verification-bank-submit')).not.toBeInTheDocument();
  });

  it('lets an approved account be replaced, and Cancel keeps it', () => {
    setup(row({ status: 'APPROVED', bank: imps, bank_check: { state: 'MATCHED', registered_name: 'ASHA RAO' }, bank_attempts_left: 2 }));
    expect(screen.getByTestId('verification-bank-note')).toHaveTextContent('Confirmed by your bank.');
    expect(screen.queryByTestId('verification-bank-attempts')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('verification-bank-change'));

    expect(screen.getByTestId('verification-bank-submit')).toBeInTheDocument();
    expect(screen.getByTestId('verification-bank-attempts')).toHaveTextContent('2');
    // The masked number is never seeded back into the form.
    expect(screen.getByTestId('verification-bank-account_number')).toHaveValue('');
    fireEvent.click(screen.getByTestId('verification-bank-cancel'));
    expect(screen.queryByTestId('verification-bank-submit')).not.toBeInTheDocument();
    expect(screen.getByTestId('verification-bank-change')).toBeInTheDocument();
  });

  it('closes the form and refetches once a replacement check lands', async () => {
    const upi = { payout_method: 'UPI' as const, account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: 'asha@okhdfc' };
    const submitMock: MockedResponse = {
      request: { query: SUBMIT_BANK_VERIFICATION, variables: { input: { payout_method: 'UPI', account_holder_name: 'Asha Rao', upi_id: 'asha@okhdfc' } } },
      result: { data: { submitBankVerification: { type: 'BANK_ACCOUNT', status: 'APPROVED', bank_check: { state: 'MATCHED' } } } },
    };
    const { onChanged } = setup(row({ status: 'APPROVED', bank: upi, bank_check: { state: 'MATCHED' } }), [submitMock]);
    fireEvent.click(screen.getByTestId('verification-bank-change'));
    fireEvent.click(screen.getByTestId('verification-bank-submit'));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('verification-bank-submit')).not.toBeInTheDocument();
  });

  it('reopens the form after a failed check, with its reason', () => {
    setup(row({ status: 'REJECTED', reject_reason: 'Account is closed', bank: imps, bank_check: { state: 'FAILED' } }));
    expect(screen.getByText('Account is closed')).toBeInTheDocument();
    expect(screen.getByTestId('verification-bank-submit')).toBeInTheDocument();
    expect(screen.queryByTestId('verification-bank-note')).not.toBeInTheDocument();
  });
});

describe('BankAccountCard on the member web', () => {
  const calm = (item: Verification) =>
    render(
      <MockedProvider mocks={[]}>
        <CardSurfaceContext.Provider value={{}}>
          <BankAccountCard item={item} onChanged={vi.fn()} onError={vi.fn()} />
        </CardSurfaceContext.Provider>
      </MockedProvider>,
    );

  it('reads the account on file as key and value rows, checks left included', () => {
    calm(row({ status: 'APPROVED', bank: imps, bank_check: { state: 'MATCHED', registered_name: 'ASHA RAO' }, bank_attempts_left: 2 }));
    const onFile = screen.getByTestId('verification-bank-summary');
    expect(within(onFile).getByText('Account on file')).toBeInTheDocument();
    expect(within(onFile).getByText('IMPS · ••••9012 · HDFC0001234')).toBeInTheDocument();
    expect(within(screen.getByTestId('verification-bank-registered-name')).getByText('ASHA RAO')).toBeInTheDocument();
    const left = screen.getByTestId('verification-bank-attempts');
    expect(within(left).getByText('Checks left today')).toBeInTheDocument();
    expect(within(left).getByText('2')).toBeInTheDocument();
    expect(screen.getByTestId('verification-bank-change')).toBeInTheDocument();
  });
});
