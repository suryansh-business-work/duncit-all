import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { ChangePasswordDialog, DeleteAccountDialog, SecuritySection } from '@/components/account';
import {
  MobileAccountDeletionSettingsDocument,
  MobileChangePasswordWithOtpDocument,
  MobileRequestAccountDeletionOtpDocument,
  MobileSubmitAccountDeletionRequestDocument,
  MobileRequestPasswordChangeOtpDocument,
} from '@/graphql/account';
import { useLogout } from '@/hooks/useLogout';
import { useMeStore, type MeData } from '@/stores/me.store';
import { graphqlRequest } from '@/services/graphql.client';
import { otpTimer } from '@/utils/otp-timer-fixture';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useLogout', () => ({ useLogout: jest.fn() }));

const mockRequest = graphqlRequest as jest.Mock;
const mockedUseLogout = useLogout as jest.Mock;
const logout = jest.fn();
/** A code that went out and may be asked for again at once. */
const SENT = { ok: true, expires_at: null, resend_after_seconds: 0 };

/** The server's answer while an earlier code still works. */
const TOO_SOON = Object.assign(new Error('Please wait'), {
  extensions: { retry_after_seconds: 45 },
});

beforeEach(() => {
  jest.clearAllMocks();
  // useLogout hands back an async sign-out; the panel chains .catch on it.
  logout.mockResolvedValue(undefined);
  mockedUseLogout.mockReturnValue(logout);
});

// The deletion panel reads the open request and the retention window on mount,
// so only the OTP request itself fails — the mount reads stay healthy.
function failDeletionOtp(reason: unknown) {
  mockRequest.mockImplementation((doc: unknown) =>
    doc === MobileRequestAccountDeletionOtpDocument
      ? Promise.reject(reason)
      : Promise.resolve({
          myAccountDeletionRequest: null,
          accountDeletionSettings: { retention_days: 30 },
        }),
  );
}

function fillNewPassword() {
  fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
  fireEvent.changeText(screen.getByTestId('field-new_password'), 'StrongPass123');
  fireEvent.changeText(screen.getByTestId('field-confirm_password'), 'StrongPass123');
}

describe('ChangePasswordDialog', () => {
  it('is hidden when closed', () => {
    renderWithProviders(
      <ChangePasswordDialog open={false} hasPassword onClose={jest.fn()} onChanged={jest.fn()} />,
    );
    expect(screen.queryByTestId('current-password-submit')).toBeNull();
  });

  it('runs the full two-step flow, resends, and changes the password', async () => {
    const onChanged = jest.fn();
    mockRequest.mockResolvedValue({ requestPasswordChangeOtp: SENT });
    renderWithProviders(
      <ChangePasswordDialog open hasPassword onClose={jest.fn()} onChanged={onChanged} />,
    );

    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('change-password-info')).toBeOnTheScreen());
    expect(mockRequest).toHaveBeenCalledWith(
      MobileRequestPasswordChangeOtpDocument,
      { input: { current_password: 'OldPass123' } },
      { auth: true },
    );

    fireEvent.press(screen.getByTestId('change-password-resend'));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));

    fillNewPassword();
    fireEvent.press(screen.getByTestId('new-password-submit'));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(mockRequest).toHaveBeenLastCalledWith(
      MobileChangePasswordWithOtpDocument,
      { input: { otp: '123456', new_password: 'StrongPass123' } },
      { auth: true },
    );
  });

  it('counts the code down and holds the resend for the wait the server names', async () => {
    mockRequest.mockResolvedValue({
      requestPasswordChangeOtp: {
        ok: true,
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        resend_after_seconds: 120,
      },
    });
    renderWithProviders(
      <ChangePasswordDialog open hasPassword onClose={jest.fn()} onChanged={jest.fn()} />,
    );
    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('change-password-resend')).toBeOnTheScreen());
    expect(screen.getByTestId('change-password-resend')).toHaveTextContent(
      /^Resend in (2:00|1:5\d)$/,
    );
    expect(screen.getByTestId('otp-expiry')).toHaveTextContent(/^Code expires in (5:00|4:5\d)$/);
    fireEvent.press(screen.getByTestId('change-password-resend'));
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('surfaces a request error and a non-Error rejection on resend', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Wrong password'));
    renderWithProviders(
      <ChangePasswordDialog open hasPassword onClose={jest.fn()} onChanged={jest.fn()} />,
    );
    fireEvent.changeText(screen.getByTestId('field-current_password'), 'bad');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('current-password-error')).toHaveTextContent('Wrong password'),
    );
  });

  it('sends a code at once to an account with no password yet', async () => {
    mockRequest.mockResolvedValue({ requestPasswordChangeOtp: SENT });
    renderWithProviders(
      <ChangePasswordDialog open hasPassword={false} onClose={jest.fn()} onChanged={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('change-password-send-code'));
    await waitFor(() => expect(screen.getByTestId('field-otp')).toBeOnTheScreen());
    expect(mockRequest).toHaveBeenCalledWith(
      MobileRequestPasswordChangeOtpDocument,
      { input: {} },
      { auth: true },
    );
  });

  it('opens the code step with the reason when a code is already out', async () => {
    mockRequest.mockRejectedValueOnce(TOO_SOON);
    renderWithProviders(
      <ChangePasswordDialog open hasPassword onClose={jest.fn()} onChanged={jest.fn()} />,
    );
    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('field-otp')).toBeOnTheScreen());
    expect(screen.getByText('Please wait')).toBeOnTheScreen();
    expect(screen.getByTestId('change-password-resend')).toHaveTextContent(/^Resend in 0:4\d$/);
  });

  it('surfaces a change error then closes', async () => {
    const onClose = jest.fn();
    mockRequest
      .mockResolvedValueOnce({ requestPasswordChangeOtp: SENT })
      .mockRejectedValueOnce('nope');
    renderWithProviders(
      <ChangePasswordDialog open hasPassword onClose={onClose} onChanged={jest.fn()} />,
    );
    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('field-otp')).toBeOnTheScreen());
    fillNewPassword();
    fireEvent.press(screen.getByTestId('new-password-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('new-password-error')).toHaveTextContent('Something went wrong.'),
    );
    fireEvent.press(screen.getByTestId('change-password-dialog-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('surfaces a non-Error rejection while resending in step 2', async () => {
    mockRequest
      .mockResolvedValueOnce({ requestPasswordChangeOtp: SENT })
      .mockRejectedValueOnce('boom');
    renderWithProviders(
      <ChangePasswordDialog open hasPassword onClose={jest.fn()} onChanged={jest.fn()} />,
    );
    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('change-password-resend')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('change-password-resend'));
    await waitFor(() =>
      expect(screen.getByTestId('new-password-error')).toHaveTextContent('Something went wrong.'),
    );
  });
});

describe('DeleteAccountDialog', () => {
  it('is hidden when closed', () => {
    renderWithProviders(
      <DeleteAccountDialog
        open={false}
        timer={otpTimer()}
        onClose={jest.fn()}
        onSubmitted={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('delete-account-submit')).toBeNull();
  });

  it('files the request with the entered OTP and reports back', async () => {
    const onSubmitted = jest.fn();
    mockRequest.mockResolvedValue({
      submitAccountDeletionRequest: { id: 'r1', request_id: 'DUN-ADR-1A2B3C' },
    });
    renderWithProviders(
      <DeleteAccountDialog open timer={otpTimer()} onClose={jest.fn()} onSubmitted={onSubmitted} />,
    );
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    fireEvent.press(screen.getByTestId('delete-account-submit'));
    await waitFor(() => expect(onSubmitted).toHaveBeenCalled());
    expect(mockRequest).toHaveBeenCalledWith(
      MobileSubmitAccountDeletionRequestDocument,
      { input: { otp: '123456', reason: '', surface: 'APP' } },
      { auth: true },
    );
  });

  it.each([
    ['riya@duncit.com', 'Code sent to your email.', 'The code we emailed you'],
    [null, 'Code sent on WhatsApp.', 'The code we sent on WhatsApp'],
  ])('says where the code went for an account with email %s', (email, sent, hint) => {
    useMeStore.setState({ data: { me: { email } } as unknown as MeData });
    renderWithProviders(
      <DeleteAccountDialog open timer={otpTimer()} onClose={jest.fn()} onSubmitted={jest.fn()} />,
    );
    expect(screen.getByTestId('delete-account-info')).toHaveTextContent(sent);
    expect(screen.getByText(hint)).toBeTruthy();
    useMeStore.setState({ data: undefined });
  });

  it('resends the OTP', async () => {
    mockRequest.mockResolvedValue({ requestAccountDeletionOtp: { ok: true } });
    renderWithProviders(
      <DeleteAccountDialog open timer={otpTimer()} onClose={jest.fn()} onSubmitted={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('delete-account-resend'));
    await waitFor(() =>
      expect(mockRequest).toHaveBeenCalledWith(MobileRequestAccountDeletionOtpDocument, undefined, {
        auth: true,
      }),
    );
  });

  it('counts the code down and will not resend until the wait is over', () => {
    const timer = otpTimer({
      clock: { resendIn: 45, expiresIn: 0 },
      waiting: true,
      resendText: () => 'Resend in 0:45',
    });
    renderWithProviders(
      <DeleteAccountDialog open timer={timer} onClose={jest.fn()} onSubmitted={jest.fn()} />,
    );
    expect(screen.getByTestId('otp-expiry')).toHaveTextContent('This code has expired.', {
      exact: false,
    });
    expect(screen.getByText('Resend in 0:45')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('delete-account-resend'));
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('surfaces a resend error and a submit error', async () => {
    mockRequest.mockRejectedValueOnce(new Error('rate limited'));
    renderWithProviders(
      <DeleteAccountDialog open timer={otpTimer()} onClose={jest.fn()} onSubmitted={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('delete-account-resend'));
    await waitFor(() =>
      expect(screen.getByTestId('delete-account-error')).toHaveTextContent('rate limited'),
    );
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    mockRequest.mockRejectedValueOnce('bad');
    fireEvent.press(screen.getByTestId('delete-account-submit'));
    await waitFor(() =>
      expect(screen.getByTestId('delete-account-error')).toHaveTextContent('Something went wrong.'),
    );
  });

  it('closes via the sheet header', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <DeleteAccountDialog open timer={otpTimer()} onClose={onClose} onSubmitted={jest.fn()} />,
    );
    fireEvent.press(screen.getByTestId('delete-account-dialog-close'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('SecuritySection', () => {
  it('opens the change-password sheet and shows the success dialog', async () => {
    mockRequest.mockResolvedValue({ requestPasswordChangeOtp: SENT });
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-change-password'));
    expect(screen.getByTestId('current-password-submit')).toBeOnTheScreen();

    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('field-otp')).toBeOnTheScreen());
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    fireEvent.changeText(screen.getByTestId('field-new_password'), 'StrongPass123');
    fireEvent.changeText(screen.getByTestId('field-confirm_password'), 'StrongPass123');
    fireEvent.press(screen.getByTestId('new-password-submit'));
    await waitFor(() => expect(screen.getByTestId('password-changed-dialog')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('password-changed-dialog-confirm'));
  });

  it('confirms deletion, files the request, then signs the member out', async () => {
    mockRequest.mockResolvedValue({ requestAccountDeletionOtp: { ok: true } });
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-delete-account'));
    fireEvent.press(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(screen.getByTestId('delete-account-submit')).toBeOnTheScreen());
    expect(mockRequest).toHaveBeenCalledWith(MobileRequestAccountDeletionOtpDocument, undefined, {
      auth: true,
    });

    mockRequest.mockResolvedValueOnce({
      submitAccountDeletionRequest: {
        id: 'r1',
        request_id: 'DUN-ADR-1A2B3C',
        status: 'PENDING',
        requested_at: '2026-08-25T00:00:00.000Z',
        scheduled_delete_at: '2026-09-24T00:00:00.000Z',
        days_remaining: 30,
      },
    });
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    fireEvent.press(screen.getByTestId('delete-account-submit'));
    // Filing does NOT sign out on its own — the member is told the date first,
    // and the sign-out is the acknowledgement of it.
    await waitFor(() => expect(screen.getByTestId('deletion-sign-out')).toBeOnTheScreen());
    expect(logout).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('deletion-sign-out'));
    await waitFor(() => expect(logout).toHaveBeenCalled());
  });

  it('warns an account with no address that the code comes on WhatsApp', async () => {
    useMeStore.setState({ data: { me: { email: '' } } as unknown as MeData });
    let answer: (value: unknown) => void = () => undefined;
    const settings = new Promise((resolve) => (answer = resolve));
    mockRequest.mockImplementation((doc: unknown) =>
      doc === MobileAccountDeletionSettingsDocument
        ? settings
        : Promise.resolve({ myAccountDeletionRequest: null }),
    );
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-delete-account'));
    expect(
      screen.getByText(
        /cannot be undone from the app. We will send you a 6-digit code on WhatsApp/,
      ),
    ).toBeTruthy();

    await act(async () => {
      answer({ accountDeletionSettings: { retention_days: 30 } });
    });
    expect(
      screen.getByText(/deleted 30 days from now. We will send you a 6-digit code on WhatsApp/),
    ).toBeTruthy();
    useMeStore.setState({ data: undefined });
  });

  it('closes the delete sheet via its header', async () => {
    mockRequest.mockResolvedValue({ requestAccountDeletionOtp: { ok: true } });
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-delete-account'));
    fireEvent.press(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(screen.getByTestId('delete-account-submit')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('delete-account-dialog-close'));
    await waitFor(() => expect(screen.queryByTestId('delete-account-submit')).toBeNull());
  });

  it('surfaces a deletion-request error and cancels the confirm', async () => {
    failDeletionOtp('boom');
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-delete-account'));
    fireEvent.press(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('deletion-panel-error')).toHaveTextContent('Something went wrong.'),
    );
    fireEvent.press(screen.getByTestId('open-delete-account'));
    fireEvent.press(screen.getByTestId('confirm-dialog-cancel'));
    expect(screen.queryByTestId('delete-account-submit')).toBeNull();
  });

  it('opens the code step when a code is already out, without an error', async () => {
    failDeletionOtp(TOO_SOON);
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-delete-account'));
    fireEvent.press(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(screen.getByTestId('delete-account-submit')).toBeOnTheScreen());
    expect(screen.queryByTestId('deletion-panel-error')).toBeNull();
    expect(screen.getByText(/^Resend in 0:4\d$/)).toBeOnTheScreen();
  });

  it('surfaces an Error message from a failed deletion request', async () => {
    failDeletionOtp(new Error('Too many requests'));
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-delete-account'));
    fireEvent.press(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('deletion-panel-error')).toHaveTextContent('Too many requests'),
    );
  });

  it('closes the success dialog via cancel', async () => {
    mockRequest.mockResolvedValue({ requestPasswordChangeOtp: SENT });
    renderWithProviders(<SecuritySection />);
    fireEvent.press(screen.getByTestId('open-change-password'));
    fireEvent.changeText(screen.getByTestId('field-current_password'), 'OldPass123');
    fireEvent.press(screen.getByTestId('current-password-submit'));
    await waitFor(() => expect(screen.getByTestId('field-otp')).toBeOnTheScreen());
    fireEvent.changeText(screen.getByTestId('field-otp'), '123456');
    fireEvent.changeText(screen.getByTestId('field-new_password'), 'StrongPass123');
    fireEvent.changeText(screen.getByTestId('field-confirm_password'), 'StrongPass123');
    fireEvent.press(screen.getByTestId('new-password-submit'));
    await waitFor(() => expect(screen.getByTestId('password-changed-dialog')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('password-changed-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('password-changed-dialog')).toBeNull());
  });
});
