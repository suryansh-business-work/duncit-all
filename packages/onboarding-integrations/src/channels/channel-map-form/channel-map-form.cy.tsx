import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { fallbackT } from '../../i18n';
import { LIMITS } from '../../labels';
import type { ChannelSettings } from '../../types';
import ChannelMapForm from './channel-map-form';
import { channelValuesFrom, makeChannelMapSchema } from './channel-map-form.types';

const ns = 'onboardingIntegrations.channels';
const BOOKED = 'onboarding.meeting.booked';
const settings = (over: Partial<ChannelSettings> = {}): ChannelSettings => ({
  openwa_account: '',
  updated_at: null,
  events: [
    { event: 'onboarding.email.verification', email: true, openwa: false, openwa_available: false, openwa_text: '', replaces_aisensy: false },
    { event: BOOKED, email: true, openwa: false, openwa_available: true, openwa_text: 'Hi {{name}}', replaces_aisensy: true },
    { event: 'onboarding.application.approved', email: false, openwa: false, openwa_available: true, openwa_text: '', replaces_aisensy: false },
  ],
  ...over,
});

describe('channel map schema', () => {
  const schema = makeChannelMapSchema(fallbackT);
  const row = (over = {}) => ({ event: BOOKED, openwa: true, openwa_text: 'Hi', ...over });

  it('accepts OpenWA on with a message and a number', () => {
    expect(schema.safeParse({ openwa_account: 'acc-main', events: [row()] }).success).toBe(true);
  });

  it('accepts everything off with no number picked', () => {
    expect(schema.safeParse({ openwa_account: '', events: [row({ openwa: false, openwa_text: '' })] }).success).toBe(true);
  });

  it('needs the number before any event goes on OpenWA', () => {
    const result = schema.safeParse({ openwa_account: '  ', events: [row()] });
    expect(result.error?.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([['openwa_account', fallbackT(`${ns}.accountRequired`)]]);
  });

  it('needs a message for an event switched on, under the limit', () => {
    const blank = schema.safeParse({ openwa_account: 'acc', events: [row({ openwa_text: '   ' })] });
    expect(blank.error?.issues[0]).toMatchObject({ path: ['events', 0, 'openwa_text'], message: fallbackT(`${ns}.messageRequired`) });
    const long = schema.safeParse({ openwa_account: 'acc', events: [row({ openwa_text: 'x'.repeat(LIMITS.messageMax + 1) })] });
    expect(long.error?.issues[0].message).toBe(fallbackT(`${ns}.messageTooLong`, { vars: { max: LIMITS.messageMax } }));
  });

  it('takes only what the server saves from the settings', () => {
    expect(channelValuesFrom(settings({ openwa_account: 'acc' }))).toEqual({
      openwa_account: 'acc',
      events: [
        { event: 'onboarding.email.verification', openwa: false, openwa_text: '' },
        { event: BOOKED, openwa: false, openwa_text: 'Hi {{name}}' },
        { event: 'onboarding.application.approved', openwa: false, openwa_text: '' },
      ],
    });
  });
});

describe('ChannelMapForm', () => {
  it('keeps the email code email-only, and switches OpenWA on for an event with its message', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    render(<ChannelMapForm settings={settings({ openwa_account: 'acc-main' })} accounts={['acc-main', 'acc-2']} onSubmit={onSubmit} />);

    const code = screen.getByTestId('channel-onboarding.email.verification');
    expect(within(code).getByText(fallbackT(`${ns}.emailOnly`))).toBeInTheDocument();
    expect(within(code).queryByRole('switch')).toBeNull();
    expect(screen.queryByText(fallbackT(`${ns}.replacesAisensy`))).toBeNull();
    expect(screen.getByTestId('channel-map-save')).toBeDisabled();

    fireEvent.click(screen.getByTestId(`openwa-${BOOKED}`));
    // Switching it on stops the AiSensy message, and the screen says so.
    expect(screen.getByText(fallbackT(`${ns}.replacesAisensy`))).toBeInTheDocument();
    fireEvent.change(screen.getByTestId(`openwa-text-${BOOKED}`), { target: { value: 'Hi {{name}}, booked for {{date}}' } });
    fireEvent.click(screen.getByTestId('channel-map-save'));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      openwa_account: 'acc-main',
      events: [
        { event: 'onboarding.email.verification', openwa: false, openwa_text: '' },
        { event: BOOKED, openwa: true, openwa_text: 'Hi {{name}}, booked for {{date}}' },
        { event: 'onboarding.application.approved', openwa: false, openwa_text: '' },
      ],
    });
  });

  it('refuses OpenWA with no number and no message, on the fields', async () => {
    const onSubmit = vi.fn(async (_values: unknown) => undefined);
    render(<ChannelMapForm settings={settings()} accounts={[]} onSubmit={onSubmit} />);
    expect(screen.getByText(fallbackT(`${ns}.noAccounts`))).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('openwa-onboarding.application.approved'));
    fireEvent.click(screen.getByTestId('channel-map-save'));
    expect(await screen.findByText(fallbackT(`${ns}.accountRequired`))).toBeInTheDocument();
    expect(screen.getByText(fallbackT(`${ns}.messageRequired`))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('lists the saved number even when it is not connected right now', () => {
    render(<ChannelMapForm settings={settings({ openwa_account: 'acc-old' })} accounts={['acc-main']} onSubmit={vi.fn()} />);
    fireEvent.mouseDown(screen.getByRole('combobox'));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['acc-old', 'acc-main']);
  });

  it('shows the placeholders a message may use', () => {
    render(<ChannelMapForm settings={settings({ events: [{ ...settings().events[1], openwa: true }] })} accounts={['acc']} onSubmit={vi.fn()} />);
    expect(screen.getByText(/\{\{request_no\}\}/)).toBeInTheDocument();
  });
});
