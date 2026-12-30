// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { openStore, setUpStoreApp, type Answers } from '../../../__tests__/support/store-app';

setUpStoreApp();
vi.mock('../GoogleSignInButton', () => ({ GoogleSignInButton: () => <button type="button">Google</button> }));

const open = async (google_client_id: string, answers: Answers = {}) => {
  const store = await openStore('/', { EcommStoreHome: { storeHome: [] }, EcommStoreGoogleSignInConfig: { publicClientConfig: { google_client_id } }, ...answers });
  await store.user.click(screen.getAllByRole('button', { name: /sign in/i })[0]);
  return { ...store, dialog: within(await screen.findByRole('dialog', { name: 'Sign in' })) };
};

describe('the sign-in dialog', () => {
  it('says what an account is for, and takes a password or a one-time code', async () => {
    const { user, dialog } = await open('');
    expect(dialog.getByText('Track orders and start returns')).toBeTruthy();
    expect(dialog.getByTestId('sign-in-welcome').querySelector('img')?.getAttribute('src')).toBe('/store-art/hero-home.webp');
    const password = dialog.getByRole('button', { name: 'Password', pressed: true });
    await user.click(password);
    expect(dialog.getByLabelText(/^Password/, { selector: 'input' })).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: 'One-time code' }));
    expect(dialog.getByRole('button', { name: 'Send code' })).toBeTruthy();
    expect(dialog.queryByLabelText(/^Password/, { selector: 'input' })).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Google' })).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Close sign in' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  const SENT = { ok: true, registered: true, sent: true, expires_at: null, resend_after_seconds: 0, test_code: null, __typename: 'LoginOtpRequestResult' };
  /** Opens on the one-time code and asks for one; each ask takes the next answer, an Error refusing it. */
  const askForCode = async (sends: (object | Error)[], login: () => unknown = () => ({ loginWithOtp: { token: 'token-1', __typename: 'AuthPayload' } })) => {
    const store = await open('', {
      EcommStoreRequestLoginOtp: () => {
        const next = sends.shift();
        if (next instanceof Error) throw next;
        return { requestLoginOtp: next };
      },
      EcommStoreLoginWithOtp: login,
    });
    await store.user.click(store.dialog.getByRole('button', { name: 'One-time code' }));
    await store.user.type(store.dialog.getByRole('textbox', { name: /Email/ }), 'asha@example.com');
    await store.user.click(store.dialog.getByRole('button', { name: 'Send code' }));
    return store;
  };
  const tooSoon = () => Object.assign(new Error('Please wait'), { extensions: { retry_after_seconds: 45 } });

  it('signs in with a code, showing how long it works and when another may be asked for', async () => {
    const expires_at = new Date(Date.now() + 300_000).toISOString();
    const { user, dialog, asked } = await askForCode([{ ...SENT, test_code: '111111' }, { ...SENT, expires_at, resend_after_seconds: 60 }]);
    expect(await dialog.findByText(/111111/)).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: 'Send again' }));
    expect((await dialog.findByRole('timer')).textContent).toMatch(/^Code expires in (5:00|4:5\d)$/);
    expect((dialog.getByRole('button', { name: /^Resend in (1:00|0:5\d)$/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(dialog.queryByText(/111111/)).toBeNull();
    await user.type(dialog.getByRole('textbox', { name: /code/i }), '222222');
    await user.click(dialog.getByRole('button', { name: /verify/i }));
    await waitFor(() => expect(asked('EcommStoreLoginWithOtp')).toEqual([{ input: { channel: 'EMAIL', email: 'asha@example.com', otp: '222222' } }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens the code box when a code is already out, and says why a resend or a code was refused', async () => {
    const { user, dialog } = await askForCode([tooSoon()], () => { throw new Error('Incorrect code'); });
    const code = await dialog.findByRole('textbox', { name: /code/i });
    expect(dialog.getByRole('button', { name: /^Resend in 0:4\d$/ })).toBeTruthy();
    await user.type(code, '000000');
    await user.click(dialog.getByRole('button', { name: /verify/i }));
    expect(await dialog.findByText('Incorrect code')).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: /different|change/i }));
    expect(dialog.getByRole('button', { name: 'Send code' })).toBeTruthy();
  });

  it('says why no code went out, the first time and again', async () => {
    const { user, dialog } = await askForCode([new Error('Mail is down'), { ...SENT, registered: false }, { ...SENT, sent: false }, SENT, new Error('Mail is down')]);
    const send = () => user.click(dialog.getByRole('button', { name: 'Send code' }));
    expect(await dialog.findByText('Mail is down')).toBeTruthy();
    await send();
    await waitFor(() => expect(dialog.queryByText('Mail is down')).toBeNull());
    const unknown = (await dialog.findByRole('alert')).textContent;
    await send();
    await waitFor(() => expect(dialog.getByRole('alert').textContent).not.toBe(unknown));
    await send();
    await user.click(await dialog.findByRole('button', { name: 'Send again' }));
    expect(await dialog.findByText('Mail is down')).toBeTruthy();
  });

  it('offers Google once the store has it set up', async () => {
    const { dialog } = await open('client-1');
    expect(await dialog.findByRole('button', { name: 'Google' })).toBeTruthy();
  });
});
