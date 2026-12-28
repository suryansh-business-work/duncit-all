import { describe, expect, it, vi } from 'vitest';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import LoginOtpStep from '../LoginOtpStep';
import { LOGIN_WITH_OTP, REQUEST_LOGIN_OTP } from '../queries';
import { useOtpLogin } from '../useOtpLogin';

const LOOKUP = { channel: 'EMAIL', email: 'riya@example.test' };
const USER = {
  user_id: 'u1',
  first_name: 'Riya',
  email: LOOKUP.email,
  roles: ['USER'],
  onboarding_survey_completed: true,
};

const answered = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: REQUEST_LOGIN_OTP, variables: { input: LOOKUP } },
  result: {
    data: {
      requestLoginOtp: {
        ok: true,
        registered: true,
        channel: 'EMAIL',
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        resend_after_seconds: 0,
        expires_in_minutes: 5,
        sent: true,
        test_code: null,
        ...over,
      },
    },
  },
});
const refused = (message: string, extensions?: Record<string, unknown>): MockedResponse => ({
  request: { query: REQUEST_LOGIN_OTP, variables: { input: LOOKUP } },
  result: { errors: [new GraphQLError(message, { extensions })] },
});
const signIn = (result: MockedResponse['result']): MockedResponse => ({
  request: { query: LOGIN_WITH_OTP, variables: { input: { ...LOOKUP, otp: '123456' } } },
  result,
});

function setup(mocks: MockedResponse[]) {
  const onAuthed = vi.fn().mockResolvedValue(undefined);
  const onBack = vi.fn();
  function Step() {
    return <LoginOtpStep otp={useOtpLogin(onAuthed)} onBack={onBack} />;
  }
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter>
        <Step />
      </MemoryRouter>
    </MockedProvider>,
  );
  return { onAuthed, onBack };
}

const typeInto = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId).querySelector('input') as HTMLInputElement, { target: { value } });

async function askForCode() {
  typeInto('recovery-destination', LOOKUP.email);
  await waitFor(() => expect(screen.getByTestId('recovery-send-code')).toBeEnabled());
  fireEvent.click(screen.getByTestId('recovery-send-code'));
}

async function enterCode() {
  typeInto('recovery-otp', '123456');
  await waitFor(() => expect(screen.getByTestId('recovery-verify-code')).toBeEnabled());
  fireEvent.click(screen.getByTestId('recovery-verify-code'));
}

describe('Continue with OTP', () => {
  it('sends a code, shows how long it works, and signs in with it', async () => {
    const { onAuthed } = setup([
      answered({ resend_after_seconds: 60 }),
      signIn({ data: { loginWithOtp: { token: 'tok-1', user: USER } } }),
    ]);
    await askForCode();
    expect(await screen.findByRole('timer')).toHaveTextContent(/^Code expires in (5:00|4:5\d)$/);
    expect(screen.getByTestId('recovery-resend')).toBeDisabled();
    expect(screen.getByTestId('recovery-resend')).toHaveTextContent(/^Resend in (1:00|0:5\d)$/);
    await enterCode();
    await waitFor(() => expect(onAuthed).toHaveBeenCalledWith('tok-1', expect.objectContaining({ user_id: 'u1' })));
  });

  it('sends another code to the same address, waiting longer after it', async () => {
    setup([answered(), answered({ resend_after_seconds: 120 })]);
    await askForCode();
    fireEvent.click(await screen.findByTestId('recovery-resend'));
    await waitFor(() => expect(screen.getByTestId('recovery-resend')).toHaveTextContent(/^Resend in (2:00|1:5\d)$/));
  });

  it('opens the code box when a code is already out, with the reason', async () => {
    setup([refused('Wait 45s before asking for another code', { retry_after_seconds: 45 })]);
    await askForCode();
    expect(await screen.findByTestId('recovery-otp')).toBeInTheDocument();
    expect(screen.getByTestId('otp-login-error')).toHaveTextContent('Wait 45s');
    expect(screen.getByTestId('recovery-resend')).toHaveTextContent(/^Resend in 0:4\d$/);
  });

  it('stays on the address when the send fails, nothing was delivered, or there is no account', async () => {
    setup([refused('Mail server is down'), answered({ sent: false }), answered({ registered: false })]);
    await askForCode();
    expect(await screen.findByTestId('otp-login-error')).toHaveTextContent('Mail server is down');
    fireEvent.click(screen.getByTestId('recovery-send-code'));
    expect(await screen.findByTestId('recovery-not-sent')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-send-code'));
    expect(await screen.findByTestId('recovery-not-found')).toBeInTheDocument();
    expect(screen.queryByTestId('recovery-otp')).not.toBeInTheDocument();
  });

  it('says why a code was refused, and goes back a step at a time', async () => {
    const { onAuthed, onBack } = setup([answered(), signIn({ errors: [new GraphQLError('Incorrect code')] })]);
    await askForCode();
    await screen.findByTestId('recovery-otp');
    await enterCode();
    expect(await screen.findByTestId('otp-login-error')).toHaveTextContent('Incorrect code');
    expect(onAuthed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('otp-back'));
    expect(screen.getByTestId('recovery-send-code')).toBeInTheDocument();
    expect(screen.queryByTestId('otp-login-error')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-channel-PHONE'));
    expect(screen.getByTestId('recovery-channel-PHONE')).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByTestId('otp-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('signs nobody in when the server answers with no session, and reads a blank answer as no account', async () => {
    const { onAuthed } = setup([
      { request: { query: REQUEST_LOGIN_OTP, variables: { input: LOOKUP } }, result: { data: { requestLoginOtp: null } } },
      answered({ expires_in_minutes: null }),
      signIn({ data: { loginWithOtp: null } }),
    ]);
    await askForCode();
    expect(await screen.findByTestId('recovery-not-found')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-send-code'));
    await screen.findByTestId('recovery-otp');
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('recovery-verify-code')).toBeEnabled());
    expect(onAuthed).not.toHaveBeenCalled();
  });
});
