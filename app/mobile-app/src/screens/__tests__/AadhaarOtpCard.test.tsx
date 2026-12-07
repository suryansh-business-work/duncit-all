import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { AadhaarOtpCard } from '@/screens/VerificationScreen/AadhaarOtpCard';
import type { Verification } from '@/hooks/useVerifications';
import { renderWithProviders } from '@/utils/test-utils';

const doc = { base64: 'abc', mimeType: 'image/jpeg', fileName: 'aadhaar.jpg', size: 1024 };

const row = (over: Record<string, unknown> = {}) =>
  ({
    type: 'AADHAAR',
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
    ...over,
  }) as unknown as Verification;

function setup(
  item: Verification,
  over: Partial<Record<'onRequestOtp' | 'onVerifyOtp' | 'onSubmitCard', jest.Mock>> = {},
  busy = false,
) {
  const props = {
    onPickImage: jest.fn().mockResolvedValue(doc),
    onPickPdf: jest.fn().mockResolvedValue(null),
    onSubmitCard: jest.fn().mockResolvedValue(undefined),
    onRequestOtp: jest.fn().mockResolvedValue(undefined),
    onVerifyOtp: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  const view = renderWithProviders(<AadhaarOtpCard item={item} busy={busy} {...props} />);
  const setBusy = (next: boolean) =>
    view.rerender(<AadhaarOtpCard item={item} busy={next} {...props} />);
  return { ...props, setBusy };
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

async function sendOtp() {
  fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
  await press('verification-aadhaar-send-otp');
  return screen.findByTestId('verification-aadhaar-otp-sent');
}

describe('AadhaarOtpCard (native)', () => {
  it('asks for the OTP with the digits, shows where it went, then verifies it', async () => {
    const { onRequestOtp, onVerifyOtp } = setup(row());
    expect(await sendOtp()).toHaveTextContent(
      'OTP sent to the mobile number linked with Aadhaar XXXX XXXX 5246',
    );
    expect(onRequestOtp).toHaveBeenCalledWith('499118665246');

    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    await press('verification-aadhaar-verify-otp');
    await waitFor(() => expect(onVerifyOtp).toHaveBeenCalledWith('123456'));
    expect(screen.getByTestId('verification-aadhaar-otp-number-step')).toBeOnTheScreen();
  });

  it('names a wrong Aadhaar and asks for no OTP', async () => {
    const { onRequestOtp } = setup(row());
    fireEvent.changeText(screen.getByTestId('field-value'), '2341 2341 2345');
    await press('verification-aadhaar-send-otp');
    expect(
      await screen.findByText('Enter the 12-digit Aadhaar number exactly as printed on the card'),
    ).toBeOnTheScreen();
    expect(onRequestOtp).not.toHaveBeenCalled();
  });

  it('asks for a six-digit OTP before verifying', async () => {
    const { onVerifyOtp } = setup(row());
    await sendOtp();
    fireEvent.changeText(screen.getByTestId('field-otp'), '123');
    await press('verification-aadhaar-verify-otp');
    expect(await screen.findByText('Enter the 6-digit OTP')).toBeOnTheScreen();
    expect(onVerifyOtp).not.toHaveBeenCalled();
  });

  it('says why the vendor refused and stays on the number', async () => {
    setup(row(), { onRequestOtp: jest.fn().mockRejectedValue(new Error('Daily limit reached')) });
    fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
    await press('verification-aadhaar-send-otp');
    expect(await screen.findByTestId('verification-aadhaar-otp-error')).toHaveTextContent(
      'Daily limit reached',
    );
    expect(screen.getByTestId('verification-aadhaar-otp-number-step')).toBeOnTheScreen();
  });

  it('keeps the OTP step after a wrong OTP, with the localized fallback for a bare failure', async () => {
    setup(row(), { onVerifyOtp: jest.fn().mockRejectedValue('boom') });
    await sendOtp();
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    await press('verification-aadhaar-verify-otp');
    expect(await screen.findByTestId('verification-aadhaar-otp-error')).toHaveTextContent(
      'Could not verify. Please try again.',
    );
    expect(screen.getByTestId('verification-aadhaar-otp-step')).toBeOnTheScreen();
  });

  it('goes back to the number from the OTP step', async () => {
    setup(row());
    await sendOtp();
    await press('verification-aadhaar-change-number');
    expect(screen.getByTestId('verification-aadhaar-otp-number-step')).toBeOnTheScreen();
  });

  it('switches to the card upload, sends it there, and switches back', async () => {
    const { onSubmitCard } = setup(row());
    await press('verification-aadhaar-use-card');
    await press('verification-aadhaar-photo');
    fireEvent.changeText(screen.getByTestId('field-value'), '4991 1866 5246');
    await press('verification-aadhaar-submit');
    await waitFor(() => expect(onSubmitCard).toHaveBeenCalledWith('4991 1866 5246', doc));

    await press('verification-aadhaar-use-otp');
    expect(screen.getByTestId('verification-aadhaar-send-otp')).toBeOnTheScreen();
  });

  it('shows the sending label while busy', () => {
    setup(row(), {}, true);
    expect(screen.getByTestId('verification-aadhaar-send-otp')).toHaveTextContent('Sending…');
  });

  it('says it is verifying while the OTP check runs', async () => {
    const { setBusy } = setup(row());
    await sendOtp();
    setBusy(true);
    expect(screen.getByTestId('verification-aadhaar-verify-otp')).toHaveTextContent('Verifying…');
  });

  it('shows the last four on file and no form once approved', async () => {
    setup(row({ status: 'APPROVED', aadhaar_last4: '5246' }));
    // A verified type starts closed: the person opens it to read it.
    await press('verification-AADHAAR-toggle');
    expect(screen.getByTestId('verification-aadhaar-on-file')).toHaveTextContent(
      'Aadhaar on file: XXXX XXXX 5246',
    );
    expect(screen.queryByTestId('verification-aadhaar-send-otp')).toBeNull();
  });

  it('keeps the OTP form under a rejected Aadhaar, with the reason', () => {
    setup(row({ status: 'REJECTED', aadhaar_last4: '5246', reject_reason: 'Name differs' }));
    expect(screen.getByTestId('verification-aadhaar-on-file')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-aadhaar-send-otp')).toBeOnTheScreen();
    expect(screen.getByText('Name differs')).toBeOnTheScreen();
  });
});
