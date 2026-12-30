import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, whereabouts } from '../campaign-testkit';
import { campaignSettingsMock, makeCampaignSettings, updateCampaignSettingsMock } from '../mocks';

const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));
// The picker's own sections are MUI's to test; here it is a box that holds a time of day.
vi.mock('@mui/x-date-pickers/TimePicker', () => ({
  TimePicker: ({ label, value, disabled, onChange, slotProps }: {
    label: string;
    value: Date;
    disabled: boolean;
    onChange: (time: Date | null) => void;
    slotProps: { textField: { helperText: string; error: boolean } };
  }) => (
    <label>
      <input
        aria-label={label}
        disabled={disabled}
        aria-invalid={slotProps.textField.error}
        value={`${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`}
        onChange={(event) => onChange(event.target.value ? new Date(`2026-01-01T${event.target.value}:00`) : null)}
      />
      <span>{slotProps.textField.helperText}</span>
    </label>
  ),
}));

import CampaignSettingsPage from '../../src/pages/campaigns/settings/CampaignSettingsPage';

const renderSettings = (mocks: MockedResponse[] = [campaignSettingsMock()], tab = '') => {
  const search = tab && `?selectedtab=${tab}`;
  return renderCampaigns(<CampaignSettingsPage />, { mocks, entry: `/campaigns/settings${search}` });
};

const field = (name: RegExp | string) => screen.findByLabelText(name);
const change = async (name: RegExp | string, value: string) => fireEvent.change(await field(name), { target: { value } });
/** Saving waits for something to save. */
const save = async () => {
  const button = screen.getByRole('button', { name: 'Save' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
};

beforeEach(() => {
  userCtx.roles = ['MARKETING_MANAGER'];
  vi.clearAllMocks();
});

describe('campaign settings', () => {
  it('open on the general ones, and move by tab', async () => {
    renderSettings();
    expect(await screen.findByRole('form', { name: 'General' })).toBeInTheDocument();
    expect(await field('From')).toHaveValue('21:00');
    fireEvent.click(screen.getByRole('tab', { name: 'Social' }));
    expect(await screen.findByRole('form', { name: 'Social' })).toBeInTheDocument();
    expect(whereabouts()).toBe('/campaigns/settings?selectedtab=social');
    expect(await field(/Read a post’s figures every/)).toHaveValue(6);
  });

  it('save one tab and leave the others as they are', async () => {
    const onRequest = vi.fn();
    renderSettings([campaignSettingsMock(), updateCampaignSettingsMock(makeCampaignSettings({ quiet_enabled: true, quiet_from: '22:30', attribution_days: 14 }), { onRequest })]);
    expect(await screen.findByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.click(screen.getByRole('switch', { name: 'Quiet hours' }));
    await change('From', '22:30');
    await change(/Count conversions for/, '14');
    await save();
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Settings saved.'));
    expect(onRequest).toHaveBeenCalledWith({ input: { quiet_enabled: true, quiet_from: '22:30', quiet_to: '09:00', attribution_days: 14, utm_enabled: true, require_consent: false } });
    // What the server answered is what the form now starts from.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    expect(await field('From')).toHaveValue('22:30');
  });

  it('can hold email and WhatsApp to people who said yes', async () => {
    const onRequest = vi.fn();
    renderSettings([campaignSettingsMock(), updateCampaignSettingsMock(makeCampaignSettings({ require_consent: true }), { onRequest })]);
    const only = await screen.findByRole('switch', { name: 'Send only to people who said yes' });
    expect(only).not.toBeChecked();
    fireEvent.click(only);
    await save();
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith({ input: expect.objectContaining({ require_consent: true }) }));
  });

  it('take test addresses one to a line', async () => {
    const onRequest = vi.fn();
    renderSettings([campaignSettingsMock(), updateCampaignSettingsMock(undefined, { onRequest })], 'email');
    expect(await field(/Test emails go to/)).toHaveValue('qa@duncit.com');
    await change(/Test emails go to/, 'qa@duncit.com\nasha@example.com');
    await change('Reply-to', ' care@duncit.com ');
    await save();
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith({ input: { email_per_minute: 120, email_cap_count: 0, email_cap_days: 7, email_reply_to: 'care@duncit.com', email_test_to: ['qa@duncit.com', 'asha@example.com'] } }));
  });

  it('hold WhatsApp to what the wallet can pay for', async () => {
    const onRequest = vi.fn();
    renderSettings([campaignSettingsMock(), updateCampaignSettingsMock(undefined, { onRequest })], 'whatsapp');
    fireEvent.click(await screen.findByRole('switch', { name: 'Stop a send the wallet cannot pay for' }));
    await change(/Warn when the wallet is at or below/, '99.50');
    await save();
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith({ input: { whatsapp_per_minute: 60, whatsapp_block_low_wallet: false, whatsapp_low_wallet: 99.5 } }));
  });

  it('say where app campaigns are shown, and need somewhere', async () => {
    const onRequest = vi.fn();
    renderSettings([campaignSettingsMock(makeCampaignSettings({ app_devices: ['IOS'] })), updateCampaignSettingsMock(undefined, { onRequest })], 'app');
    const ios = await screen.findByRole('button', { name: 'iOS app' });
    fireEvent.click(ios);
    await save();
    expect(await screen.findByText('Pick at least one device')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Android app' }));
    await save();
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith({ input: { app_per_minute: 3000, app_devices: ['ANDROID'], popup_days: 7 } }));
  });

  it('refuse what the server would', async () => {
    const onRequest = vi.fn();
    renderSettings([campaignSettingsMock(), updateCampaignSettingsMock(undefined, { onRequest })], 'email');
    await change(/Emails a minute/, '1001');
    await change(/Counted over/, '2.5');
    await change('Reply-to', 'care');
    await change(/Test emails go to/, 'nobody');
    expect(await screen.findByText('Enter a number from 1 to 1,000')).toBeInTheDocument();
    expect(screen.getByText('Enter a number from 1 to 90')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('nobody is not a valid email address')).toBeInTheDocument();
    await save();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    expect(onRequest).not.toHaveBeenCalled();
  });

  it('need a time that is one', async () => {
    renderSettings();
    await change('To', '');
    expect(await screen.findByText('Enter a time such as 21:00')).toBeInTheDocument();
    expect(await field('To')).toHaveAttribute('aria-invalid', 'true');
  });

  it('say why they could not be saved', async () => {
    renderSettings([campaignSettingsMock(), updateCampaignSettingsMock(undefined, { failWith: 'attribution_days: too big' })]);
    await change(/Count conversions for/, '30');
    await save();
    expect(await screen.findByText('attribution_days: too big')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('say when they cannot be read', async () => {
    renderSettings([campaignSettingsMock(undefined, { failWith: 'No settings today' })]);
    expect(await screen.findByText('No settings today')).toBeInTheDocument();
  });

  it('can be read and not changed by somebody who only runs campaigns', async () => {
    userCtx.roles = ['CITY_ADMIN'];
    renderSettings([campaignSettingsMock()], 'app');
    expect(await screen.findByText('Only a marketing manager can change these.')).toBeInTheDocument();
    expect(await field(/App messages a minute/)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'iOS app' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
