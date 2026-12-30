import { describe, expect, it } from 'vitest';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import ForgotPasswordPage from '../ForgotPasswordPage';
import { COMPLETE_PASSWORD_RESET, REQUEST_PASSWORD_RESET_CODE, VERIFY_PASSWORD_RESET_CODE } from '../queries';

const LOOKUP = { channel: 'EMAIL', email: 'riya@example.test' };
const NEW_PASSWORD = 'StrongPass123';

const answered = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: REQUEST_PASSWORD_RESET_CODE, variables: { input: LOOKUP } },
  result: {
    data: {
      requestPasswordResetCode: {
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
const verify = (result: MockedResponse['result']): MockedResponse => ({
  request: { query: VERIFY_PASSWORD_RESET_CODE, variables: { input: { ...LOOKUP, otp: '123456' } } },
  result,
});
const complete = (result: MockedResponse['result']): MockedResponse => ({
  request: {
    query: COMPLETE_PASSWORD_RESET,
    variables: { input: { reset_token: 'grant-1', new_password: NEW_PASSWORD } },
  },
  result,
});
const refused = (message: string, extensions?: Record<string, unknown>) => ({
  errors: [new GraphQLError(message, { extensions })],
});

/** Opened from "Forgot password?" with what the sign-in box held, or plainly. */
function open(mocks: MockedResponse[], email?: string) {
  const state = email === undefined ? null : { recovery: { channel: 'EMAIL', draft: { email, extension: '+91', number: '' } } };
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[{ pathname: '/forgot-password', state }]}>
        <ForgotPasswordPage />
      </MemoryRouter>
    </MockedProvider>,
  );
}

const typeInto = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId).querySelector('input') as HTMLInputElement, { target: { value } });

async function askForCode() {
  typeInto('recovery-destination', LOOKUP.email);
  await waitFor(() => expect(screen.getByTestId('recovery-send-code')).toBeEnabled());
  fireEvent.click(screen.getByTestId('recovery-send-code'));
}

async function enterCode() {
  await screen.findByTestId('recovery-otp');
  typeInto('recovery-otp', '123456');
  await waitFor(() => expect(screen.getByTestId('recovery-verify-code')).toBeEnabled());
  fireEvent.click(screen.getByTestId('recovery-verify-code'));
}

async function savePassword() {
  const form = await screen.findByTestId('recovery-password-step');
  for (const name of ['new_password', 'confirm_password']) {
    fireEvent.change(form.querySelector(`input[name="${name}"]`) as HTMLInputElement, { target: { value: NEW_PASSWORD } });
  }
  const save = form.querySelector('button[type="submit"]') as HTMLButtonElement;
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
}

describe('ForgotPasswordPage', () => {
  it('takes a code, then a new password, and points back to sign-in', async () => {
    open([
      answered({ resend_after_seconds: 30 }),
      verify({ data: { verifyPasswordResetCode: { ok: true, reset_token: 'grant-1' } } }),
      complete({ data: { completePasswordReset: true } }),
    ]);
    await askForCode();
    expect(await screen.findByRole('timer')).toHaveTextContent(/^Code expires in (5:00|4:5\d)$/);
    expect(screen.getByTestId('recovery-resend')).toHaveTextContent(/^Resend in 0:(30|2\d)$/);
    await enterCode();
    await savePassword();
    expect(await screen.findByTestId('recovery-success')).toBeInTheDocument();
    expect(screen.getByTestId('recovery-go-login')).toHaveAttribute('href', '/login');
  });

  it('sends the code at once to the address the sign-in box held', async () => {
    open([answered()], LOOKUP.email);
    expect(await screen.findByTestId('recovery-otp')).toBeInTheDocument();
  });

  it('only fills the box in when what was typed is not an address', async () => {
    open([], 'riya@');
    expect(screen.getByTestId('recovery-destination').querySelector('input')).toHaveValue('riya@');
    expect(screen.queryByTestId('recovery-otp')).not.toBeInTheDocument();
  });

  it('sends another code, and waits as long as a refused one says', async () => {
    open([
      answered(),
      { ...answered(), result: refused('Wait 120s before asking for another code', { retry_after_seconds: 120 }) },
    ]);
    await askForCode();
    fireEvent.click(await screen.findByTestId('recovery-resend'));
    expect(await screen.findByTestId('recovery-error')).toHaveTextContent('Wait 120s');
    expect(screen.getByTestId('recovery-resend')).toBeDisabled();
    expect(screen.getByTestId('recovery-resend')).toHaveTextContent(/^Resend in (2:00|1:5\d)$/);
  });

  it('says why a code or a new password was refused, and goes back a step', async () => {
    open([
      answered(),
      verify(refused('Incorrect code')),
      verify({ data: { verifyPasswordResetCode: { ok: true, reset_token: 'grant-1' } } }),
      complete(refused('Choose a password you have not used')),
    ]);
    await askForCode();
    await enterCode();
    expect(await screen.findByTestId('recovery-error')).toHaveTextContent('Incorrect code');
    fireEvent.click(screen.getByTestId('recovery-verify-code'));
    await savePassword();
    expect(await screen.findByText('Choose a password you have not used')).toBeInTheDocument();
    expect(screen.queryByTestId('recovery-success')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-back'));
    expect(screen.queryByTestId('recovery-password-step')).not.toBeInTheDocument();
  });

  it('keeps the code step when the server hands back no grant, and reads a blank answer as no account', async () => {
    open([
      { ...answered(), result: { data: { requestPasswordResetCode: null } } },
      answered({ expires_in_minutes: null }),
      verify({ data: { verifyPasswordResetCode: null } }),
    ]);
    await askForCode();
    expect(await screen.findByTestId('recovery-not-found')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('recovery-channel-EMAIL'));
    fireEvent.click(screen.getByTestId('recovery-send-code'));
    await enterCode();
    await waitFor(() => expect(screen.getByTestId('recovery-verify-code')).toBeEnabled());
    expect(screen.queryByTestId('recovery-password-step')).not.toBeInTheDocument();
  });
});
