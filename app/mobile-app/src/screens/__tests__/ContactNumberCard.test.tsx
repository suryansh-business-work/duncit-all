import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ContactNumberCard } from '@/screens/VerificationScreen/ContactNumberCard';
import type { Verification } from '@/hooks/useVerifications';
import { renderWithProviders } from '@/utils/test-utils';

const row = (over: Record<string, unknown> = {}) =>
  ({
    type: 'PHONE',
    status: 'NOT_SUBMITTED',
    document_url: null,
    address: null,
    reject_reason: null,
    contact_number: '+91 ******5678',
    ...over,
  }) as unknown as Verification;

/** What the server answers when a code went out and may be asked for again at once. */
const SENT = { expires_at: null, resend_after_seconds: 0, test_code: null };

function setup(
  item: Verification,
  over: Partial<Record<'onRequest' | 'onConfirm', jest.Mock>> = {},
  busy = false,
) {
  const props = {
    onRequest: jest.fn().mockResolvedValue(SENT),
    onConfirm: jest.fn().mockResolvedValue(undefined),
    ...over,
  };
  const field = item.type === 'WHATSAPP' ? 'WHATSAPP' : 'PHONE';
  renderWithProviders(<ContactNumberCard item={item} field={field} busy={busy} {...props} />);
  return props;
}

async function press(testID: string) {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

describe('ContactNumberCard (native)', () => {
  it('sends an SMS code to the number on file, then confirms the typed code', async () => {
    const { onRequest, onConfirm } = setup(row());
    expect(screen.getByTestId('verification-phone-on-file')).toHaveTextContent(
      'Number on file: +91 ******5678',
    );
    await press('verification-phone-send-code');
    expect(onRequest).toHaveBeenCalledWith('PHONE');
    expect(await screen.findByTestId('verification-phone-otp-sent')).toHaveTextContent(
      'Code sent by SMS to +91 ******5678',
    );
    expect(screen.queryByTestId('verification-phone-test-code')).toBeNull();

    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    await press('verification-phone-verify-otp');
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('PHONE', '123456'));
    expect(screen.getByTestId('verification-phone-send-code')).toBeOnTheScreen();
  });

  it('shows the test code when no provider is set up and says the WhatsApp code went on WhatsApp', async () => {
    setup(row({ type: 'WHATSAPP' }), {
      onRequest: jest.fn().mockResolvedValue({ ...SENT, test_code: '424242' }),
    });
    await press('verification-whatsapp-send-code');
    expect(await screen.findByTestId('verification-whatsapp-otp-sent')).toHaveTextContent(
      'Code sent on WhatsApp to +91 ******5678',
    );
    expect(screen.getByTestId('verification-whatsapp-test-code')).toHaveTextContent(
      'Test code (no SMS or WhatsApp provider is set up yet): 424242',
    );
  });

  it('counts the code down, and holds the next one for the wait the server names', async () => {
    const answer = {
      expires_at: new Date(Date.now() + 300_000).toISOString(),
      resend_after_seconds: 60,
      test_code: null,
    };
    setup(row(), { onRequest: jest.fn().mockResolvedValue(answer) });
    await press('verification-phone-send-code');
    expect(await screen.findByTestId('otp-expiry')).toHaveTextContent(
      /^Code expires in (5:00|4:5\d)$/,
    );
    await press('verification-phone-change-number');
    expect(screen.getByText(/^Resend in (1:00|0:5\d)$/)).toBeOnTheScreen();
    expect(screen.getByTestId('verification-phone-send-code').props['aria-disabled']).toBe(true);
  });

  it('asks for six digits before confirming', async () => {
    const { onConfirm } = setup(row());
    await press('verification-phone-send-code');
    await screen.findByTestId('verification-phone-otp-sent');
    fireEvent.changeText(screen.getByTestId('field-otp'), '12');
    await press('verification-phone-verify-otp');
    expect(await screen.findByText('Enter the 6-digit OTP')).toBeOnTheScreen();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('says why the code could not be sent and stays on the send step', async () => {
    setup(row(), { onRequest: jest.fn().mockRejectedValue(new Error('SMS could not be sent')) });
    await press('verification-phone-send-code');
    expect(await screen.findByTestId('verification-phone-error')).toHaveTextContent(
      'SMS could not be sent',
    );
    expect(screen.getByTestId('verification-phone-send-code')).toBeOnTheScreen();
  });

  it('opens the code box when a code is already out', async () => {
    const refusal = Object.assign(new Error('Please wait'), {
      extensions: { retry_after_seconds: 45 },
    });
    setup(row(), { onRequest: jest.fn().mockRejectedValue(refusal) });
    await press('verification-phone-send-code');
    expect(await screen.findByTestId('field-otp')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-phone-error')).toHaveTextContent('Please wait');
  });

  it('says a wrong code is wrong and lets the person ask for a new one', async () => {
    setup(row(), { onConfirm: jest.fn().mockRejectedValue(new Error('Incorrect code')) });
    await press('verification-phone-send-code');
    await screen.findByTestId('verification-phone-otp-sent');
    fireEvent.changeText(screen.getByTestId('field-otp'), '000000');
    await press('verification-phone-verify-otp');
    expect(await screen.findByTestId('verification-phone-error')).toHaveTextContent(
      'Incorrect code',
    );
    await press('verification-phone-change-number');
    expect(screen.getByTestId('verification-phone-send-code')).toBeOnTheScreen();
  });

  it('asks the person to add a number in the profile when none is on file', () => {
    setup(row({ type: 'WHATSAPP', contact_number: null }));
    expect(screen.getByTestId('verification-whatsapp-missing')).toHaveTextContent(
      'Add your WhatsApp number in your profile, then verify it here.',
    );
    expect(screen.queryByTestId('verification-whatsapp-send-code')).toBeNull();
  });

  it('shows a verified number closed, with the number once opened', async () => {
    setup(row({ status: 'VERIFIED_BY_APP' }));
    expect(screen.getByTestId('verification-PHONE-toggle')).toHaveProp('aria-expanded', false);
    expect(screen.queryByTestId('verification-phone-on-file')).toBeNull();
    await press('verification-PHONE-toggle');
    expect(screen.getByTestId('verification-phone-on-file')).toBeVisible();
    expect(screen.queryByTestId('verification-phone-send-code')).toBeNull();
  });

  it('labels the send button while busy', () => {
    setup(row(), {}, true);
    expect(screen.getByTestId('verification-phone-send-code')).toBeOnTheScreen();
  });
});
