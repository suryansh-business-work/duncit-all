import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { BankAccountCard } from '@/screens/VerificationScreen/BankAccountCard';
import type { Verification } from '@/hooks/useVerifications';
import { renderWithProviders } from '@/utils/test-utils';

const imps = {
  payout_method: 'IMPS',
  account_holder_name: 'Asha Rao',
  account_number: '••••9012',
  ifsc_code: 'HDFC0001234',
  upi_id: '',
};

const row = (over: Record<string, unknown> = {}) =>
  ({
    type: 'BANK_ACCOUNT',
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
    ...over,
  }) as unknown as Verification;

function setup(
  item: Verification,
  over: Partial<Record<'onSubmit' | 'onRefresh', jest.Mock>> = {},
  busy = false,
) {
  const props = {
    onSubmit: jest.fn().mockResolvedValue(undefined),
    onRefresh: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  renderWithProviders(<BankAccountCard item={item} busy={busy} {...props} />);
  return props;
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

describe('BankAccountCard — the form', () => {
  it('starts on UPI and sends the UPI ID with the holder name', async () => {
    const { onSubmit } = setup(row({ bank_attempts_left: 3 }));
    expect(screen.getByText('Checks left today')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-bank-attempts')).toHaveTextContent('3');
    expect(screen.getByTestId('verification-bank-method-UPI').props['aria-checked']).toBe(true);
    expect(screen.queryByTestId('field-account_number')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-account_holder_name'), 'Asha Rao');
    fireEvent.changeText(screen.getByTestId('field-upi_id'), 'asha@okhdfc');
    await press('verification-bank-submit');

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        payout_method: 'UPI',
        account_holder_name: 'Asha Rao',
        upi_id: 'asha@okhdfc',
      }),
    );
  });

  it('asks for account number and IFSC on a bank transfer, and sends only those', async () => {
    const { onSubmit } = setup(row());
    await press('verification-bank-method-NEFT');
    expect(screen.queryByTestId('field-upi_id')).toBeNull();
    fireEvent.changeText(screen.getByTestId('field-account_holder_name'), 'Asha Rao');
    fireEvent.changeText(screen.getByTestId('field-account_number'), '123456789012');
    fireEvent.changeText(screen.getByTestId('field-ifsc_code'), 'hdfc0001234');
    await press('verification-bank-submit');

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        payout_method: 'NEFT',
        account_holder_name: 'Asha Rao',
        account_number: '123456789012',
        ifsc_code: 'HDFC0001234',
      }),
    );
  });

  it('names the missing fields and sends nothing', async () => {
    const { onSubmit } = setup(row());
    await press('verification-bank-submit');

    await waitFor(() =>
      expect(screen.getByText('Enter the account holder name')).toBeOnTheScreen(),
    );
    expect(screen.getByText('Enter your UPI ID')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the server refusal, or the localized message when it has none', async () => {
    const onSubmit = jest
      .fn()
      .mockRejectedValueOnce(new Error('Razorpay could not reach the bank'))
      .mockRejectedValueOnce('boom');
    setup(row(), { onSubmit });
    fireEvent.changeText(screen.getByTestId('field-account_holder_name'), 'Asha Rao');
    fireEvent.changeText(screen.getByTestId('field-upi_id'), 'asha@okhdfc');
    await press('verification-bank-submit');
    await waitFor(() =>
      expect(screen.getByTestId('verification-bank-error')).toHaveTextContent(
        'Razorpay could not reach the bank',
      ),
    );

    await press('verification-bank-submit');
    await waitFor(() =>
      expect(screen.getByTestId('verification-bank-error')).toHaveTextContent(
        'Could not verify the account. Please try again.',
      ),
    );
  });

  it('says why it cannot send once the daily checks are used up', () => {
    setup(row({ bank_attempts_left: 0 }));
    expect(screen.getByTestId('verification-bank-exhausted')).toHaveTextContent(
      /used all bank checks for today/,
    );
    expect(screen.getByTestId('verification-bank-submit').props['aria-disabled']).toBe(true);
  });

  it('says it is checking while busy', () => {
    setup(row(), {}, true);
    expect(screen.getByTestId('verification-bank-submit')).toHaveTextContent('Checking…');
  });
});

describe('BankAccountCard — the check', () => {
  it('offers Check status while the bank answers', async () => {
    const { onRefresh } = setup(
      row({ status: 'PENDING', bank: imps, bank_check: { state: 'IN_PROGRESS' } }),
    );
    expect(screen.getByText('Account on file')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-bank-summary')).toHaveTextContent(
      'IMPS · ••••9012 · HDFC0001234',
    );
    expect(screen.getByTestId('verification-bank-note')).toHaveTextContent(
      /Your bank is confirming this account/,
    );
    expect(screen.queryByTestId('verification-bank-submit')).toBeNull();
    await press('verification-bank-check-status');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('verification-bank-refresh-error')).toBeNull();
  });

  it('says why a status check failed', async () => {
    setup(row({ status: 'PENDING', bank: imps, bank_check: { state: 'IN_PROGRESS' } }), {
      onRefresh: jest.fn().mockRejectedValue(new Error('Razorpay is unreachable')),
    });
    await press('verification-bank-check-status');
    await waitFor(() =>
      expect(screen.getByTestId('verification-bank-refresh-error')).toHaveTextContent(
        'Razorpay is unreachable',
      ),
    );
  });

  it('shows the name the bank holds when it differs, and waits for the team', () => {
    setup(
      row({
        status: 'PENDING',
        bank: imps,
        bank_check: { state: 'MISMATCH', registered_name: 'A RAO' },
      }),
    );
    expect(screen.getByText('Name at the bank')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-bank-registered-name')).toHaveTextContent('A RAO');
    expect(screen.getByTestId('verification-bank-note')).toHaveTextContent(/different name/);
    expect(screen.queryByTestId('verification-bank-check-status')).toBeNull();
    expect(screen.queryByTestId('verification-bank-submit')).toBeNull();
  });

  it('lets an approved account be replaced, and Cancel keeps it', async () => {
    setup(
      row({
        status: 'APPROVED',
        bank: imps,
        bank_check: { state: 'MATCHED' },
        bank_attempts_left: 2,
      }),
    );
    // A verified type starts closed: the person opens it to read it.
    await press('verification-BANK_ACCOUNT-toggle');
    expect(screen.getByTestId('verification-bank-note')).toHaveTextContent(
      'Confirmed by your bank.',
    );
    // The status card keeps the day's remaining checks in view.
    expect(screen.getByTestId('verification-bank-attempts')).toHaveTextContent('2');
    await press('verification-bank-change');

    // The masked number is never seeded back into the form.
    expect(screen.getByTestId('field-account_number').props.value).toBe('');
    expect(screen.getByTestId('field-ifsc_code').props.value).toBe('HDFC0001234');
    await press('verification-bank-cancel');
    expect(screen.queryByTestId('verification-bank-submit')).toBeNull();
    expect(screen.getByTestId('verification-bank-change')).toBeOnTheScreen();
  });

  it('closes the form once a replacement check lands', async () => {
    const upi = {
      ...imps,
      payout_method: 'UPI',
      account_number: '',
      ifsc_code: '',
      upi_id: 'asha@okhdfc',
    };
    const { onSubmit } = setup(
      row({ status: 'APPROVED', bank: upi, bank_check: { state: 'MATCHED' } }),
    );
    await press('verification-BANK_ACCOUNT-toggle');
    await press('verification-bank-change');
    await press('verification-bank-submit');

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByTestId('verification-bank-submit')).toBeNull());
  });

  it('reopens the form after a failed check, with its reason', () => {
    setup(
      row({
        status: 'REJECTED',
        reject_reason: 'Account is closed',
        bank: imps,
        bank_check: { state: 'FAILED' },
      }),
    );
    expect(screen.getByText('Account is closed')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-bank-submit')).toBeOnTheScreen();
    expect(screen.queryByTestId('verification-bank-note')).toBeNull();
  });
});

describe('BankAccountCard — the page layout', () => {
  it('draws no fact rows before anything is on file', () => {
    setup(row());
    expect(screen.queryByTestId('verification-bank-summary')).toBeNull();
    expect(screen.queryByTestId('verification-bank-attempts')).toBeNull();
  });

  it('boxes the ₹1 note with the form', () => {
    setup(row());
    expect(screen.getByTestId('verification-bank-info')).toHaveTextContent(/₹1 to this account/);
  });
});
