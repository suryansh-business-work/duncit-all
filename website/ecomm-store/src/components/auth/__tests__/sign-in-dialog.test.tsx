// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';

import { openStore, setUpStoreApp } from '../../../__tests__/support/store-app';

setUpStoreApp();
vi.mock('../GoogleSignInButton', () => ({ GoogleSignInButton: () => <button type="button">Google</button> }));

const open = async (google_client_id: string) => {
  const store = await openStore('/', { EcommStoreHome: { storeHome: [] }, EcommStoreGoogleSignInConfig: { publicClientConfig: { google_client_id } } });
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

  it('offers Google once the store has it set up', async () => {
    const { dialog } = await open('client-1');
    expect(await dialog.findByRole('button', { name: 'Google' })).toBeTruthy();
  });
});
