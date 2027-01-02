/**
 * The bank form that starts Razorpay's ₹1 check: the fields follow the method,
 * only the chosen half is sent, and a used-up daily cap stops it.
 */
import { type MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PinnedActionProvider, type PinnedActionBar } from '@duncit/ui/pinned-action';

const { default: BankAccountForm } = await import('../src/mui/BankAccountForm');
const { SUBMIT_BANK_VERIFICATION } = await import('../src/mui/queries');
const { bankValuesFrom } = await import('../src');
const { CardSurfaceContext } = await import('../src/mui/appearance');

const done = (state: string) => ({ data: { submitBankVerification: { type: 'BANK_ACCOUNT', status: 'APPROVED', bank_check: { state } } } });

const upiMock: MockedResponse = {
  request: {
    query: SUBMIT_BANK_VERIFICATION,
    variables: { input: { payout_method: 'UPI', account_holder_name: 'Asha Rao', upi_id: 'asha@okhdfc' } },
  },
  result: done('MATCHED'),
};

const impsMock: MockedResponse = {
  request: {
    query: SUBMIT_BANK_VERIFICATION,
    variables: {
      input: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234' },
    },
  },
  result: done('IN_PROGRESS'),
};

function setup(mocks: MockedResponse[], over: { exhausted?: boolean; onCancel?: () => void } = {}) {
  const onChanged = vi.fn();
  const onError = vi.fn();
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <BankAccountForm
        defaultValues={bankValuesFrom({ bank: null })}
        exhausted={over.exhausted ?? false}
        onChanged={onChanged}
        onError={onError}
        onCancel={over.onCancel}
      />
    </MockedProvider>,
  );
  return { onChanged, onError };
}

const fill = (name: string, value: string) => fireEvent.change(screen.getByTestId(`verification-bank-${name}`), { target: { value } });

function chooseMethod(label: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Verify by' }));
  fireEvent.click(within(screen.getByRole('listbox')).getByText(label));
}

describe('BankAccountForm', () => {
  it('picks the method by chip on the member web, showing that method’s fields', () => {
    render(
      <MockedProvider mocks={[]}>
        <CardSurfaceContext.Provider value={{}}>
          <BankAccountForm defaultValues={bankValuesFrom({ bank: null })} exhausted={false} onChanged={vi.fn()} onError={vi.fn()} />
        </CardSurfaceContext.Provider>
      </MockedProvider>,
    );
    expect(screen.queryByRole('combobox')).toBeNull();
    const bank = screen.getByTestId('verification-bank-method-IMPS');
    fireEvent.click(bank);
    expect(bank.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('verification-bank-account_number')).toBeTruthy();
    fireEvent.click(screen.getByTestId('verification-bank-method-UPI'));
    expect(screen.getByTestId('verification-bank-upi_id')).toBeTruthy();
  });

  it('starts on UPI and sends the UPI ID with the holder name', async () => {
    const { onChanged, onError } = setup([upiMock]);
    expect(screen.queryByTestId('verification-bank-account_number')).not.toBeInTheDocument();
    fill('account_holder_name', 'Asha Rao');
    fill('upi_id', 'asha@okhdfc');
    fireEvent.click(screen.getByTestId('verification-bank-submit'));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onError).not.toHaveBeenCalled();
  });

  it('swaps the UPI box for account number and IFSC on a bank transfer', async () => {
    const { onChanged } = setup([impsMock]);
    chooseMethod('Bank account (IMPS)');
    expect(screen.queryByTestId('verification-bank-upi_id')).not.toBeInTheDocument();
    fill('account_holder_name', 'Asha Rao');
    fill('account_number', '123456789012');
    fill('ifsc_code', 'hdfc0001234');
    fireEvent.click(screen.getByTestId('verification-bank-submit'));

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  });

  it('names each missing field and sends nothing', async () => {
    const { onChanged } = setup([upiMock]);
    fireEvent.click(screen.getByTestId('verification-bank-submit'));

    expect(await screen.findByText('Enter the account holder name')).toBeInTheDocument();
    expect(screen.getByText('Enter your UPI ID')).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('passes the server refusal to the host', async () => {
    const { onChanged, onError } = setup([{ ...upiMock, error: new Error('Razorpay could not reach the bank') }]);
    fill('account_holder_name', 'Asha Rao');
    fill('upi_id', 'asha@okhdfc');
    fireEvent.click(screen.getByTestId('verification-bank-submit'));

    await waitFor(() => expect(onError).toHaveBeenCalledWith('Razorpay could not reach the bank'));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('shows why it cannot send once the daily checks are used up', () => {
    setup([], { exhausted: true });
    expect(screen.getByTestId('verification-bank-exhausted')).toHaveTextContent('You have used all bank checks for today.');
    expect(screen.getByTestId('verification-bank-submit')).toBeDisabled();
  });

  it('offers Cancel only when it replaces an account, and calls it', () => {
    const onCancel = vi.fn();
    setup([], { onCancel });
    fireEvent.click(screen.getByTestId('verification-bank-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('has no Cancel on a first verification', () => {
    setup([]);
    expect(screen.queryByTestId('verification-bank-cancel')).not.toBeInTheDocument();
  });
});

describe('BankAccountForm on a page that pins its main action', () => {
  const Bar: PinnedActionBar = ({ children, testId }) => <footer data-testid={testId}>{children}</footer>;
  const mount = (surface: Record<string, string> | null) =>
    render(
      <MockedProvider mocks={[]}>
        <PinnedActionProvider bar={Bar}>
          <CardSurfaceContext.Provider value={surface}>
            <BankAccountForm defaultValues={bankValuesFrom({ bank: null })} exhausted={false} onChanged={vi.fn()} onError={vi.fn()} />
          </CardSurfaceContext.Provider>
        </PinnedActionProvider>
      </MockedProvider>,
    );

  it('puts the submit button on the bar, still inside its form', () => {
    mount({});
    const submit = within(screen.getByTestId('verification-bank-bar')).getByTestId('verification-bank-submit');
    expect(submit.closest('form')).not.toBeNull();
  });

  it('boxes the note under the fields on the member web, and keeps the caption on a console', () => {
    const { unmount } = mount({});
    const box = screen.getByTestId('verification-bank-info');
    expect(box).toHaveTextContent('₹1');
    const upi = screen.getByTestId('verification-bank-upi_id');
    expect(upi.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    unmount();

    mount(null);
    expect(screen.queryByTestId('verification-bank-info')).toBeNull();
    expect(screen.getByText(/₹1 to this account/)).toBeTruthy();
  });
});
