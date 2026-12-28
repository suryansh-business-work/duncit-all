import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { LoginOtpStep } from '@/screens/LoginScreen/LoginOtpStep';
import { useOtpLogin } from '@/screens/LoginScreen/useOtpLogin';
import { loginWithOtp, requestLoginOtp } from '@/services/auth.service';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/auth.service', () => ({
  requestLoginOtp: jest.fn(),
  loginWithOtp: jest.fn(),
}));
const mockRequest = requestLoginOtp as jest.Mock;
const mockLogin = loginWithOtp as jest.Mock;

const LOOKUP = { channel: 'EMAIL', email: 'riya@duncit.com' };
const sent = (resend_after_seconds: number) => ({
  registered: true,
  sent: true,
  expiresInMinutes: 5,
  answer: { expires_in_minutes: 5, resend_after_seconds },
  testCode: null,
});

function setup() {
  const onAuthed = jest.fn();
  const onBack = jest.fn();
  function Step() {
    return <LoginOtpStep otp={useOtpLogin(onAuthed, 'Something went wrong')} onBack={onBack} />;
  }
  renderWithProviders(<Step />);
  return { onAuthed, onBack };
}

async function askForCode() {
  fireEvent.changeText(screen.getByTestId('field-email'), LOOKUP.email);
  await waitFor(() =>
    expect(screen.getByTestId('recovery-send-code').props['aria-disabled']).not.toBe(true),
  );
  fireEvent.press(screen.getByTestId('recovery-send-code'));
  await waitFor(() => expect(screen.getByTestId('field-otp')).toBeOnTheScreen());
}

async function enterCode() {
  fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
  await waitFor(() =>
    expect(screen.getByTestId('recovery-verify-code').props['aria-disabled']).not.toBe(true),
  );
  fireEvent.press(screen.getByTestId('recovery-verify-code'));
}

beforeEach(() => jest.resetAllMocks());

describe('Continue with OTP (native)', () => {
  it('sends a code, sends another, and signs in with it', async () => {
    mockRequest.mockResolvedValueOnce(sent(0)).mockResolvedValueOnce(sent(60));
    mockLogin.mockResolvedValue({ token: 'tok-1', surveyCompleted: true });
    const { onAuthed } = setup();
    await askForCode();
    expect(screen.getByTestId('otp-expiry')).toHaveTextContent(/^Code expires in (5:00|4:5\d)$/);
    fireEvent.press(screen.getByTestId('recovery-resend'));
    await waitFor(() =>
      expect(screen.getByTestId('recovery-resend')).toHaveTextContent(/^Resend in (1:00|0:5\d)$/),
    );
    expect(mockRequest).toHaveBeenLastCalledWith(LOOKUP);
    await enterCode();
    await waitFor(() => expect(onAuthed).toHaveBeenCalledWith('tok-1', true));
    expect(mockLogin).toHaveBeenCalledWith(LOOKUP, '123456');
  });

  it('opens the code box when a code is already out, then says a wrong one is wrong', async () => {
    mockRequest.mockRejectedValue(
      Object.assign(new Error('Please wait'), { extensions: { retry_after_seconds: 45 } }),
    );
    mockLogin.mockRejectedValue(new Error('Incorrect code'));
    const { onAuthed, onBack } = setup();
    await askForCode();
    expect(screen.getByTestId('otp-login-error')).toHaveTextContent('Please wait');
    await enterCode();
    await waitFor(() =>
      expect(screen.getByTestId('otp-login-error')).toHaveTextContent('Incorrect code'),
    );
    expect(onAuthed).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('otp-back'));
    expect(screen.getByTestId('recovery-send-code')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('otp-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
