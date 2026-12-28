import { Linking } from 'react-native';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import * as docs from '@/graphql/profile';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithTheme } from '@/test-utils';
import { SecurityTab } from '../profile/SecurityTab';

/** Profile › Security: the password, the authenticator app, and signing out everywhere. */
jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
const WAIT = { timeout: 3000 };
const accounts = {
  has_password: true,
  password_changed_at: '2026-11-01T10:00:00.000Z' as string | null,
  last_login_at: null,
  last_login_provider: null,
  two_factor_enabled: false,
  two_factor_enabled_at: null as string | null,
  two_factor_recovery_codes_left: 0,
  google: null,
};
const SETUP = {
  secret: 'JBSWY3DPEHPK3PXP',
  otpauth_url: 'otpauth://totp/Duncit:asha?secret=JBSWY3DPEHPK3PXP',
  qr_code_data_url: 'data:image/png;base64,AAAA',
};

type Answer = (vars: Record<string, unknown>) => unknown;
let answers: Map<unknown, Answer>;
const serve = (doc: unknown, answer: Answer) => answers.set(doc, answer);
const fail =
  (message: string): Answer =>
  () => {
    throw new Error(message);
  };
const serveAccounts = (over: Partial<typeof accounts> = {}) =>
  serve(docs.CrmAppMyConnectedAccountsDocument, () => ({
    myConnectedAccounts: { ...accounts, ...over },
  }));
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const varsOf = (doc: unknown) => callsTo(doc).map(([, vars]) => vars);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  answers = new Map<unknown, Answer>([
    [
      docs.CrmAppRequestPasswordChangeOtpDocument,
      () => ({
        requestPasswordChangeOtp: { ok: true, expires_at: null, resend_after_seconds: 0 },
      }),
    ],
    [docs.CrmAppChangePasswordWithOtpDocument, () => ({ changePasswordWithOtp: true })],
    [docs.CrmAppStartTwoFactorSetupDocument, () => ({ startTwoFactorSetup: SETUP })],
    [
      docs.CrmAppEnableTwoFactorDocument,
      () => ({ enableTwoFactor: { recovery_codes: ['ABCD-EFGH', 'IJKL-MNOP'] } }),
    ],
    [
      docs.CrmAppDisableTwoFactorDocument,
      () => ({ disableTwoFactor: { two_factor_enabled: false } }),
    ],
    [docs.CrmAppSignOutEverywhereDocument, () => ({ signOutEverywhere: true })],
  ]);
  serveAccounts();
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected request');
    return answer(vars);
  });
});

const open = async () => {
  renderWithTheme(<SecurityTab />);
  await screen.findByTestId('profile-password', {}, WAIT);
};
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const press = (id: string) => fireEvent.press(screen.getByTestId(id));

describe('loading', () => {
  it('says when the settings could not be read, and tries again', async () => {
    serve(docs.CrmAppMyConnectedAccountsDocument, fail('offline'));
    renderWithTheme(<SecurityTab />);
    expect(
      await screen.findByText('Could not load your security settings.', {}, WAIT),
    ).toBeOnTheScreen();
    serveAccounts();
    press('state-retry');
    expect(await screen.findByTestId('profile-password', {}, WAIT)).toBeOnTheScreen();
  });
});

describe('the password', () => {
  it('says when it last changed, that it never did, or that there is none', async () => {
    await open();
    expect(screen.getByTestId('profile-password-status')).toHaveTextContent(/Last changed/);
    screen.unmount();
    serveAccounts({ password_changed_at: null });
    await open();
    expect(screen.getByTestId('profile-password-status')).toHaveTextContent(
      'Password set, never changed.',
    );
    screen.unmount();
    serveAccounts({ has_password: false });
    await open();
    expect(screen.getByTestId('profile-password-status')).toHaveTextContent(/No password set/);
    expect(
      within(screen.getByTestId('profile-change-password')).getByText('Create password'),
    ).toBeOnTheScreen();
  });

  it('proves the current one, takes the emailed code and the new one, and reads the date again', async () => {
    await open();
    press('profile-change-password');
    press('current-password-submit');
    expect(await screen.findByText('Enter your current password', {}, WAIT)).toBeOnTheScreen();
    type('change-password-current', 'old-secret');
    press('current-password-submit');
    expect(await screen.findByTestId('change-password-notice', {}, WAIT)).toHaveTextContent(
      /emailed you a 6-digit code/,
    );
    type('change-password-otp', '123456');
    type('change-password-new', 'new-secret-1');
    type('change-password-confirm', 'new-secret-1');
    press('new-password-submit');
    expect(await screen.findByTestId('profile-password-changed', {}, WAIT)).toBeOnTheScreen();
    expect(varsOf(docs.CrmAppRequestPasswordChangeOtpDocument)).toEqual([
      { input: { current_password: 'old-secret' } },
    ]);
    expect(varsOf(docs.CrmAppChangePasswordWithOtpDocument)).toEqual([
      { input: { otp: '123456', new_password: 'new-secret-1' } },
    ]);
    expect(screen.queryByTestId('change-password')).toBeNull();
    expect(callsTo(docs.CrmAppMyConnectedAccountsDocument)).toHaveLength(2);
    press('profile-password-changed-close');
    expect(screen.queryByTestId('profile-password-changed')).toBeNull();
  });

  it('refuses a wrong current password with the server’s words', async () => {
    serve(docs.CrmAppRequestPasswordChangeOtpDocument, fail('Current password is incorrect'));
    await open();
    press('profile-change-password');
    type('change-password-current', 'wrong');
    press('current-password-submit');
    expect(await screen.findByTestId('current-password-error', {}, WAIT)).toHaveTextContent(
      'Current password is incorrect',
    );
    expect(screen.queryByTestId('change-password-otp')).toBeNull();
  });

  it('refuses the same password, two that differ and a short code, before asking the server', async () => {
    await open();
    press('profile-change-password');
    type('change-password-current', 'old-secret');
    press('current-password-submit');
    await screen.findByTestId('change-password-otp', {}, WAIT);
    type('change-password-otp', '12');
    type('change-password-new', 'new-secret-1');
    type('change-password-confirm', 'new-secret-2');
    press('new-password-submit');
    expect(await screen.findByText('Enter the 6 digit OTP', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByTestId('change-password-confirm-error')).toBeOnTheScreen();
    type('change-password-otp', '123456');
    type('change-password-new', 'old-secret');
    type('change-password-confirm', 'old-secret');
    press('new-password-submit');
    expect(await screen.findByTestId('new-password-error', {}, WAIT)).toHaveTextContent(
      /must be different from your current one/,
    );
    expect(callsTo(docs.CrmAppChangePasswordWithOtpDocument)).toHaveLength(0);
  });

  it('sends a new code, and keeps the sheet open when the code is wrong', async () => {
    serve(docs.CrmAppChangePasswordWithOtpDocument, fail('That code is wrong'));
    await open();
    press('profile-change-password');
    type('change-password-current', 'old-secret');
    press('current-password-submit');
    await screen.findByTestId('change-password-resend', {}, WAIT);
    await act(async () => press('change-password-resend'));
    expect(callsTo(docs.CrmAppRequestPasswordChangeOtpDocument)).toHaveLength(2);
    type('change-password-otp', '000000');
    type('change-password-new', 'new-secret-1');
    type('change-password-confirm', 'new-secret-1');
    press('new-password-submit');
    expect(await screen.findByTestId('new-password-error', {}, WAIT)).toHaveTextContent(
      'That code is wrong',
    );
    expect(screen.getByTestId('change-password')).toBeOnTheScreen();
  });

  it('opens the code step when a code is already out, and shows how long it works', async () => {
    serve(docs.CrmAppRequestPasswordChangeOtpDocument, () => {
      throw Object.assign(new Error('Please wait'), { extensions: { retry_after_seconds: 45 } });
    });
    await open();
    press('profile-change-password');
    type('change-password-current', 'old-secret');
    press('current-password-submit');
    expect(await screen.findByTestId('change-password-otp', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByTestId('new-password-error')).toHaveTextContent('Please wait');
    expect(screen.getByText(/^Resend in 0:4\d$/)).toBeOnTheScreen();
    expect(screen.queryByTestId('change-password-notice')).toBeNull();
  });

  it('creates one for an account that has none, sending no current password', async () => {
    serveAccounts({ has_password: false });
    await open();
    press('profile-change-password');
    expect(screen.queryByTestId('change-password-current')).toBeNull();
    press('change-password-send-code');
    expect(await screen.findByTestId('change-password-otp', {}, WAIT)).toBeOnTheScreen();
    expect(varsOf(docs.CrmAppRequestPasswordChangeOtpDocument)).toEqual([{ input: {} }]);
  });

  it('says why the code could not be sent to an account that has none', async () => {
    serveAccounts({ has_password: false });
    serve(docs.CrmAppRequestPasswordChangeOtpDocument, fail('Too many codes'));
    await open();
    press('profile-change-password');
    press('change-password-send-code');
    expect(await screen.findByTestId('change-password-error', {}, WAIT)).toHaveTextContent(
      'Too many codes',
    );
    press('change-password-close');
    expect(screen.queryByTestId('change-password')).toBeNull();
  });

  it('shows and hides what was typed', async () => {
    await open();
    press('profile-change-password');
    expect(screen.getByTestId('change-password-current').props.secureTextEntry).toBe(true);
    fireEvent.press(screen.getByLabelText('Show password'));
    expect(screen.getByTestId('change-password-current').props.secureTextEntry).toBe(false);
    fireEvent.press(screen.getByLabelText('Hide password'));
    expect(screen.getByTestId('change-password-current').props.secureTextEntry).toBe(true);
  });
});

describe('the authenticator app', () => {
  it('turns on: scan, prove it with a code, then the recovery codes once', async () => {
    await open();
    expect(screen.getByTestId('profile-two-factor-state')).toHaveTextContent('Off');
    press('profile-two-factor-setup');
    expect(await screen.findByTestId('two-factor-qr', {}, WAIT)).toBeOnTheScreen();
    expect(screen.getByTestId('two-factor-secret')).toHaveTextContent(SETUP.secret);
    type('two-factor-enable-code', '12');
    press('two-factor-enable-submit');
    expect(
      await screen.findByText('Enter the 6-digit code from your app', {}, WAIT),
    ).toBeOnTheScreen();
    type('two-factor-enable-code', '123456');
    serveAccounts({ two_factor_enabled: true, two_factor_recovery_codes_left: 10 });
    press('two-factor-enable-submit');
    const codes = await screen.findByTestId('two-factor-recovery-codes', {}, WAIT);
    expect(within(codes).getByText('ABCD-EFGH')).toBeOnTheScreen();
    expect(varsOf(docs.CrmAppEnableTwoFactorDocument)).toEqual([{ code: '123456' }]);
    // One secret per opening, however often the screen draws.
    expect(callsTo(docs.CrmAppStartTwoFactorSetupDocument)).toHaveLength(1);
    // Only the button closes it now: a stray press must not lose the codes.
    expect(screen.getByTestId('two-factor-setup-close')).toBeDisabled();
    press('two-factor-setup-close');
    expect(screen.getByTestId('two-factor-recovery-codes')).toBeOnTheScreen();
    press('two-factor-setup-done');
    expect(screen.queryByTestId('two-factor-recovery-codes')).toBeNull();
    expect(screen.getByTestId('profile-two-factor-state')).toHaveTextContent('On');
  });

  it('copies the codes, and says when they could not be copied', async () => {
    await open();
    press('profile-two-factor-setup');
    await screen.findByTestId('two-factor-enable-code', {}, WAIT);
    type('two-factor-enable-code', '123456');
    press('two-factor-enable-submit');
    await screen.findByTestId('two-factor-recovery-copy', {}, WAIT);
    await act(async () => press('two-factor-recovery-copy'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ABCD-EFGH\nIJKL-MNOP');
    expect(screen.getByTestId('two-factor-recovery-copied')).toHaveTextContent('Copied');
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
    await act(async () => press('two-factor-recovery-copy'));
    expect(screen.getByTestId('two-factor-recovery-copied')).toHaveTextContent(/Could not copy/);
  });

  it('opens an authenticator on this phone, or says there is none and copies the key', async () => {
    await open();
    press('profile-two-factor-setup');
    await screen.findByTestId('two-factor-open-app', {}, WAIT);
    await act(async () => press('two-factor-open-app'));
    expect(Linking.openURL).toHaveBeenCalledWith(SETUP.otpauth_url);
    (Linking.openURL as jest.Mock).mockRejectedValueOnce(new Error('no app'));
    await act(async () => press('two-factor-open-app'));
    expect(screen.getByTestId('two-factor-note')).toHaveTextContent(/No authenticator app opened/);
    await act(async () => press('two-factor-copy-key'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(SETUP.secret);
    expect(screen.getByTestId('two-factor-note')).toHaveTextContent('Copied');
    (Clipboard.setStringAsync as jest.Mock).mockResolvedValueOnce(false);
    await act(async () => press('two-factor-copy-key'));
    expect(screen.getByTestId('two-factor-note')).toHaveTextContent(/Could not copy/);
  });

  it('keeps asking for the code when it is wrong', async () => {
    serve(docs.CrmAppEnableTwoFactorDocument, fail('That code is not right'));
    await open();
    press('profile-two-factor-setup');
    await screen.findByTestId('two-factor-enable-code', {}, WAIT);
    type('two-factor-enable-code', '123456');
    press('two-factor-enable-submit');
    expect(await screen.findByTestId('two-factor-enable-error', {}, WAIT)).toHaveTextContent(
      'That code is not right',
    );
    press('two-factor-setup-close');
    expect(screen.queryByTestId('two-factor-setup')).toBeNull();
  });

  it('says when setup could not start, and starts it again', async () => {
    serve(docs.CrmAppStartTwoFactorSetupDocument, fail('Try again in a minute'));
    await open();
    press('profile-two-factor-setup');
    expect(await screen.findByText('Try again in a minute', {}, WAIT)).toBeOnTheScreen();
    serve(docs.CrmAppStartTwoFactorSetupDocument, () => ({ startTwoFactorSetup: SETUP }));
    press('state-retry');
    expect(await screen.findByTestId('two-factor-qr', {}, WAIT)).toBeOnTheScreen();
  });

  it('turns off with a recovery code, and says since when it was on', async () => {
    serveAccounts({
      two_factor_enabled: true,
      two_factor_enabled_at: '2026-10-01T09:00:00.000Z',
      two_factor_recovery_codes_left: 7,
    });
    await open();
    const status = screen.getByTestId('profile-two-factor-status');
    expect(status).toHaveTextContent(/On since/);
    expect(status).toHaveTextContent(/Recovery codes left: 7\./);
    press('profile-two-factor-disable');
    type('two-factor-disable-code', 'abcd');
    press('two-factor-disable-submit');
    expect(
      await screen.findByText('Enter the 6-digit code from your app, or a recovery code', {}, WAIT),
    ).toBeOnTheScreen();
    type('two-factor-disable-code', 'ABCD-EFGH');
    serveAccounts();
    press('two-factor-disable-submit');
    await waitFor(() =>
      expect(screen.getByTestId('profile-two-factor-state')).toHaveTextContent('Off'),
    );
    expect(varsOf(docs.CrmAppDisableTwoFactorDocument)).toEqual([{ code: 'ABCD-EFGH' }]);
    expect(screen.queryByTestId('two-factor-disable-sheet')).toBeNull();
  });

  it('stays on when the code is refused, and can be let go of', async () => {
    serveAccounts({ two_factor_enabled: true });
    serve(docs.CrmAppDisableTwoFactorDocument, fail('Code expired'));
    await open();
    press('profile-two-factor-disable');
    type('two-factor-disable-code', '123456');
    press('two-factor-disable-submit');
    expect(await screen.findByTestId('two-factor-disable-error', {}, WAIT)).toHaveTextContent(
      'Code expired',
    );
    press('two-factor-disable-sheet-close');
    expect(screen.getByTestId('profile-two-factor-state')).toHaveTextContent('On');
  });
});

describe('signing out everywhere', () => {
  const signOut = jest.fn();
  beforeEach(() => {
    signOut.mockResolvedValue(undefined);
    useAuthStore.setState({ signOut });
  });

  it('asks, ends every session, then signs the app out', async () => {
    await open();
    press('profile-sign-out-all');
    press('profile-sign-out-all-confirm-cancel');
    expect(callsTo(docs.CrmAppSignOutEverywhereDocument)).toHaveLength(0);
    press('profile-sign-out-all');
    press('profile-sign-out-all-confirm-confirm');
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(callsTo(docs.CrmAppSignOutEverywhereDocument)).toHaveLength(1);
  });

  it('stays signed in, with the reason, when the sessions could not be ended', async () => {
    serve(docs.CrmAppSignOutEverywhereDocument, fail('Duncit is busy'));
    await open();
    press('profile-sign-out-all');
    press('profile-sign-out-all-confirm-confirm');
    expect(
      await screen.findByTestId('profile-sign-out-all-confirm-error', {}, WAIT),
    ).toHaveTextContent('Duncit is busy');
    expect(signOut).not.toHaveBeenCalled();
  });
});
