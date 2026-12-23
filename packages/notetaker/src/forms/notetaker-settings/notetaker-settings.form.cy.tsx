import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { en, renderWithProviders } from '../../../__tests__/testkit';
import { settings } from '../../../__tests__/fixtures';
import NotetakerSettingsForm from './notetaker-settings.form';

const number = (key: string) => screen.getByRole('spinbutton', { name: new RegExp(en(`notetaker.tech.settings.${key}`).replace(/[()%]/g, '\\$&')) });
const save = () => userEvent.click(screen.getByRole('button', { name: en('notetaker.tech.settings.save') }));

describe('NotetakerSettingsForm', () => {
  it('shows each limit’s bounds and refuses a value past them', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerSettingsForm settings={settings()} onSubmit={onSubmit} />);
    const concurrent = number('max_concurrent');
    expect(concurrent).toHaveAccessibleDescription(en('notetaker.validation.number', { vars: { min: 1, max: 4 } }));
    await user.clear(concurrent);
    await user.type(concurrent, '5');
    await save();
    await waitFor(() => expect(concurrent).toHaveAttribute('aria-invalid', 'true'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('asks for a bot name for every console', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerSettingsForm settings={settings()} onSubmit={onSubmit} />);
    const crm = screen.getByTestId('notetaker-source-CRM');
    await user.clear(within(crm).getByRole('textbox'));
    await save();
    expect(await within(crm).findByText(en('notetaker.validation.required'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves the switches, names, limits as numbers, language and consent line', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithProviders(<NotetakerSettingsForm settings={settings()} onSubmit={onSubmit} />);
    await user.click(within(screen.getByTestId('notetaker-source-ONBOARDING')).getByRole('switch'));
    const minutes = number('max_minutes');
    await user.clear(minutes);
    await user.type(minutes, '120');
    await user.click(screen.getByRole('combobox', { name: en('notetaker.tech.settings.default_language') }));
    await user.click(screen.getByRole('option', { name: en('notetaker.language.en') }));
    await save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const input = onSubmit.mock.calls[0][0];
    expect(input).toMatchObject({ enabled: true, max_minutes: 120, max_concurrent: 2, default_language: 'en', consent_message: 'This meeting is recorded by Duncit.' });
    expect(input.sources[2]).toEqual({ source: 'ONBOARDING', enabled: true, bot_name: 'Duncit Onboarding Note Taker' });
    expect(input).not.toHaveProperty('updated_at');
  });
});
