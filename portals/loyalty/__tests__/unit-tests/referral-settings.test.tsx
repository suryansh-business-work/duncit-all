/**
 * Loyalty > Refer & Earn > Settings — the message members share (it must carry
 * the link) and the gift line. The coin rate is read-only here: it is a payout
 * rule set on Duncit Coin > Coin Settings.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ReferralSettingsPage } from '../../src/pages/referrals';
import { notifySuccess } from './mocks/dialogs';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import {
  makeReferralSettings,
  referralSettingsErrorMock,
  referralSettingsMock,
  updateReferralSettingsMock,
} from '../mocks/referral.mock';

beforeEach(() => {
  notifySuccess.mockClear();
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
});
afterEach(() => resetUserContext());

const message = () => screen.getByTestId('referral-share-message') as HTMLTextAreaElement;
const giftLine = () => screen.getByLabelText(/^Gift line \(optional\)/) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Save settings' });

describe('ReferralSettingsPage', () => {
  it('loads the message, the gift line and the read-only rate, and previews the message with a sample code', async () => {
    renderWithProviders(<ReferralSettingsPage />, { mocks: [referralSettingsMock()] });
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    await waitFor(() => expect(message().value).toBe('Join me on Duncit with {code}: {link}'));
    expect(screen.getByRole('heading', { name: 'Refer & Earn settings' })).toBeInTheDocument();
    expect(giftLine().value).toBe('Both of you get coins');
    expect(screen.getByTestId('referral-rate')).toHaveTextContent('50');
    expect(screen.getByRole('link', { name: 'Duncit Coin › Coin Settings' })).toHaveAttribute('href', '/duncit-coin/settings');
    expect(screen.getByTestId('referral-preview')).toHaveTextContent(/^Join me on Duncit with DUN-9F3A2C: \S*DUN-9F3A2C\S*$/);
    expect(save()).toBeDisabled();

    // The preview follows the message as it is typed.
    fireEvent.change(message(), { target: { value: 'Earn {coins} coins: {link}' } });
    expect(screen.getByTestId('referral-preview')).toHaveTextContent(/^Earn 50 coins: \S*DUN-9F3A2C/);
    expect(save()).toBeEnabled();
  });

  it('saves an edit and says so', async () => {
    const input = { gift_description: 'A free coffee for both', share_message: 'Join me on Duncit with {code}: {link}' };
    renderWithProviders(<ReferralSettingsPage />, {
      mocks: [referralSettingsMock(), updateReferralSettingsMock(input), referralSettingsMock(makeReferralSettings(input))],
    });
    await waitFor(() => expect(giftLine().value).toBe('Both of you get coins'));
    fireEvent.change(giftLine(), { target: { value: 'A free coffee for both' } });
    fireEvent.click(save());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Referral settings saved'));
    expect(screen.queryByText('Could not save the referral settings.')).not.toBeInTheDocument();
  });

  it('shows Saving… while the write is in flight', async () => {
    const input = { gift_description: 'Coffee on us', share_message: 'Join me on Duncit with {code}: {link}' };
    renderWithProviders(<ReferralSettingsPage />, {
      mocks: [referralSettingsMock(), { ...updateReferralSettingsMock(input), delay: 60_000 }],
    });
    await waitFor(() => expect(giftLine().value).toBe('Both of you get coins'));
    fireEvent.change(giftLine(), { target: { value: 'Coffee on us' } });
    fireEvent.click(save());
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
  });

  it('refuses a message without the link, naming the placeholders', async () => {
    renderWithProviders(<ReferralSettingsPage />, { mocks: [referralSettingsMock()] });
    await waitFor(() => expect(message().value).not.toBe(''));
    fireEvent.change(message(), { target: { value: 'Use my code {code}' } });
    fireEvent.click(save());
    expect(
      await screen.findByText(/^Include the link placeholder so the message carries a signup link\. Placeholders: .*\{link\}/),
    ).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('refuses a message or a gift line longer than the server stores', async () => {
    renderWithProviders(<ReferralSettingsPage />, { mocks: [referralSettingsMock()] });
    await waitFor(() => expect(message().value).not.toBe(''));
    fireEvent.change(message(), { target: { value: `{link} ${'a'.repeat(500)}` } });
    fireEvent.change(giftLine(), { target: { value: 'g'.repeat(301) } });
    fireEvent.click(save());
    expect(await screen.findByText('Keep the share message under 500 characters.')).toBeInTheDocument();
    expect(screen.getByText('Keep the gift line under 300 characters.')).toBeInTheDocument();
  });

  it('shows what the server refused above the form', async () => {
    const input = { gift_description: 'Both of you get coins', share_message: '' };
    renderWithProviders(<ReferralSettingsPage />, {
      mocks: [referralSettingsMock(), updateReferralSettingsMock(input, true)],
    });
    await waitFor(() => expect(message().value).not.toBe(''));
    // An empty message is allowed: the app falls back to its built-in one.
    fireEvent.change(message(), { target: { value: '' } });
    fireEvent.click(save());
    expect(await screen.findByText('share_message is too long')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('shows a read-only seat the settings with no Save', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<ReferralSettingsPage />, { mocks: [referralSettingsMock()] });
    await waitFor(() => expect(message().value).not.toBe(''));
    expect(message()).toBeDisabled();
    expect(giftLine()).toBeDisabled();
    expect(screen.getByText('Your seat can read this console but not change anything in it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save settings' })).not.toBeInTheDocument();
  });

  it('says the settings could not be read, and reads them again on retry', async () => {
    renderWithProviders(<ReferralSettingsPage />, { mocks: [referralSettingsErrorMock(), referralSettingsMock()] });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(message().value).toBe('Join me on Duncit with {code}: {link}'));
  });
});
