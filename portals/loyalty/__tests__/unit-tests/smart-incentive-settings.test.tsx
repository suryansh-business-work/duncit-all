/**
 * Loyalty > Smart Incentive > Settings — the programme switch, the delay before
 * the offer pops up and the discount cap. A save sends only what changed, so it
 * never undoes another admin's edit made after this page loaded.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { SmartIncentiveSettingsPage } from '../../src/pages/smart-incentive';
import { toSettingsInput } from '../../src/pages/smart-incentive/settings/smart-incentive-settings.types';
import { notifySuccess } from './mocks/dialogs';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import {
  incentiveSettingsErrorMock,
  incentiveSettingsMock,
  makeIncentiveSettings,
  updateIncentiveSettingsMock,
} from '../mocks/smart-incentive.mock';

beforeEach(() => {
  notifySuccess.mockClear();
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
});
afterEach(() => resetUserContext());

const delay = () => screen.getByLabelText(/^Seconds before the offer shows/) as HTMLInputElement;
const max = () => screen.getByLabelText(/^Maximum discount a host may offer/) as HTMLInputElement;
const toggle = () => screen.getByRole('switch', { name: 'Smart Incentive is on' }) as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Save settings' });

describe('toSettingsInput', () => {
  it('sends only the settings that differ from the ones loaded', () => {
    const loaded = makeIncentiveSettings();
    expect(toSettingsInput({ enabled: true, delay_seconds: '30', max_discount_pct: '20' }, loaded)).toEqual({});
    expect(toSettingsInput({ enabled: false, delay_seconds: '45', max_discount_pct: '25' }, loaded)).toEqual({
      enabled: false,
      delay_seconds: 45,
      max_discount_pct: 25,
    });
  });
});

describe('SmartIncentiveSettingsPage', () => {
  it('loads the switch and both numbers, with Save off until something changes', async () => {
    renderWithProviders(<SmartIncentiveSettingsPage />, { mocks: [incentiveSettingsMock()] });
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    await waitFor(() => expect(delay().value).toBe('30'));
    expect(screen.getByRole('heading', { name: 'Smart Incentive settings' })).toBeInTheDocument();
    expect(max().value).toBe('20');
    expect(toggle().checked).toBe(true);
    expect(toggle()).toHaveAccessibleDescription(/^When off, no pod page shows an offer/);
    expect(save()).toBeDisabled();
  });

  it('switches the programme off, sending only the switch, and keeps the saved value as the new baseline', async () => {
    renderWithProviders(<SmartIncentiveSettingsPage />, {
      mocks: [incentiveSettingsMock(), updateIncentiveSettingsMock({ enabled: false })],
    });
    await waitFor(() => expect(toggle().checked).toBe(true));
    fireEvent.click(toggle());
    fireEvent.blur(toggle());
    fireEvent.click(save());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Smart Incentive settings saved'));
    // The cache now holds the saved settings, so the remounted form starts from them.
    await waitFor(() => expect(toggle().checked).toBe(false));
    expect(save()).toBeDisabled();
  });

  it('still says saved when the server answers the save with nothing to cache', async () => {
    renderWithProviders(<SmartIncentiveSettingsPage />, {
      mocks: [incentiveSettingsMock(), updateIncentiveSettingsMock({ delay_seconds: 60 }, { empty: true })],
    });
    await waitFor(() => expect(delay().value).toBe('30'));
    fireEvent.change(delay(), { target: { value: '60' } });
    fireEvent.click(save());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Smart Incentive settings saved'));
    expect(delay().value).toBe('60');
  });

  it('shows Saving… while the write is in flight', async () => {
    renderWithProviders(<SmartIncentiveSettingsPage />, {
      mocks: [incentiveSettingsMock(), updateIncentiveSettingsMock({ max_discount_pct: 25 }, { delay: 60_000 })],
    });
    await waitFor(() => expect(max().value).toBe('20'));
    fireEvent.change(max(), { target: { value: '25' } });
    fireEvent.click(save());
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
  });

  it.each([
    ['4', 'a delay under 5 seconds'],
    ['301', 'a delay over 300 seconds'],
    ['3.5', 'a fraction of a second'],
  ])('refuses %s (%s), naming the range', async (typed) => {
    renderWithProviders(<SmartIncentiveSettingsPage />, { mocks: [incentiveSettingsMock()] });
    await waitFor(() => expect(delay().value).toBe('30'));
    fireEvent.change(delay(), { target: { value: typed } });
    fireEvent.click(save());
    expect(await screen.findByText('Enter whole seconds from 5 to 300.')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it.each(['0', '91', ''])('refuses a discount cap of "%s"', async (typed) => {
    renderWithProviders(<SmartIncentiveSettingsPage />, { mocks: [incentiveSettingsMock()] });
    await waitFor(() => expect(max().value).toBe('20'));
    fireEvent.change(max(), { target: { value: typed } });
    fireEvent.click(save());
    expect(await screen.findByText('Enter a whole number from 1 to 90.')).toBeInTheDocument();
  });

  it('shows what the server refused above the form', async () => {
    renderWithProviders(<SmartIncentiveSettingsPage />, {
      mocks: [incentiveSettingsMock(), updateIncentiveSettingsMock({ max_discount_pct: 90 }, { fail: true })],
    });
    await waitFor(() => expect(max().value).toBe('20'));
    fireEvent.change(max(), { target: { value: '90' } });
    fireEvent.click(save());
    expect(await screen.findByText('max_discount_pct must be at most 90')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('shows a read-only seat every control disabled, says why, and offers no Save', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<SmartIncentiveSettingsPage />, { mocks: [incentiveSettingsMock()] });
    await waitFor(() => expect(delay().value).toBe('30'));
    expect(screen.getByText('Your seat can read this console but not change anything in it.')).toBeInTheDocument();
    expect(toggle()).toBeDisabled();
    expect(delay()).toBeDisabled();
    expect(max()).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save settings' })).not.toBeInTheDocument();
  });

  it('says the settings could not be read, and reads them again on retry', async () => {
    renderWithProviders(<SmartIncentiveSettingsPage />, { mocks: [incentiveSettingsErrorMock(), incentiveSettingsMock()] });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(delay().value).toBe('30'));
  });
});
