import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDateTime } from '@duncit/app-settings';
import NotetakerTechPage from '../src/tech/NotetakerTechPage';
import { NOTETAKER_HEALTH, NOTETAKER_SETTINGS, UPDATE_NOTETAKER_SETTINGS } from '../src/operations';
import { answer, asked, busy, mutationOf, mutationSetup, resetApollo } from './hooks-mock';
import { en, renderWithProviders } from './testkit';
import { health, settings } from './fixtures';

vi.mock('@apollo/client/react', async () => (await import('./hooks-mock')).hooks);

beforeEach(() => resetApollo());

const showTech = (healthOver = {}, settingsOver = {}) => {
  answer(NOTETAKER_HEALTH, { data: { notetakerHealth: health(healthOver) } });
  answer(NOTETAKER_SETTINGS, { data: { notetakerSettings: settings(settingsOver) } });
  return renderWithProviders(<NotetakerTechPage />);
};

describe('NotetakerTechPage', () => {
  it('shows the engine’s health, re-read every 15 seconds, and when it was checked', () => {
    showTech();
    expect(screen.getByRole('heading', { name: en('notetaker.tech.title') })).toBeInTheDocument();
    expect(asked.get(NOTETAKER_HEALTH)).toMatchObject({ pollInterval: 15000 });
    const cards = screen.getByTestId('notetaker-health');
    expect(within(cards).getByText(en('notetaker.tech.health.worker'))).toBeInTheDocument();
    expect(within(cards).getByText('1 of 2')).toBeInTheDocument();
    expect(within(cards).getByText('0.4213 USD')).toBeInTheDocument();
    expect(within(cards).getByText(en('notetaker.tech.health.checkedAt', { vars: { time: formatDateTime('2026-12-23T10:00:00.000Z') } }))).toBeInTheDocument();
  });

  it('shows a worker that is down', () => {
    showTech({ worker_reachable: false, worker_error: 'timeout', paused: true, pause_reason: 'Disk low' });
    expect(screen.getByText(`${en('notetaker.tech.health.unreachable')}: timeout`)).toBeInTheDocument();
    expect(screen.getByText(`${en('notetaker.tech.health.paused')}: Disk low`)).toBeInTheDocument();
  });

  it('shows why the health or the settings could not be read', () => {
    answer(NOTETAKER_HEALTH, { error: new Error('Health refused.') });
    answer(NOTETAKER_SETTINGS, { error: new Error('Settings refused.') });
    renderWithProviders(<NotetakerTechPage />);
    expect(screen.getByText(/Health refused\./)).toBeInTheDocument();
    expect(screen.getByText(/Settings refused\./)).toBeInTheDocument();
    expect(screen.queryByTestId('notetaker-settings-form')).not.toBeInTheDocument();
  });

  it('shows both are loading', () => {
    answer(NOTETAKER_HEALTH, { loading: true });
    answer(NOTETAKER_SETTINGS, { loading: true });
    renderWithProviders(<NotetakerTechPage />);
    expect(screen.getAllByTestId('loader')).toHaveLength(2);
  });

  it('opens the settings as stored and says when they were last saved', async () => {
    const user = userEvent.setup();
    showTech();
    expect(screen.getByText(en('notetaker.tech.settings.updatedAt', { vars: { time: formatDateTime('2026-12-20T08:00:00.000Z') } }))).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: new RegExp(en('notetaker.tech.settings.max_concurrent')) })).toHaveValue(2);
    await user.click(screen.getByRole('tab', { name: en('notetaker.console.title.ONBOARDING') }));
    expect(within(screen.getByTestId('notetaker-source-ONBOARDING')).getAllByRole('switch')[0]).not.toBeChecked();
  });

  it('leaves out the stamp for settings never saved', () => {
    showTech({}, { updated_at: null });
    expect(screen.queryByText(/Last saved/)).not.toBeInTheDocument();
    expect(screen.getByTestId('notetaker-settings-form')).toBeInTheDocument();
  });

  it('saves the settings, reads them again for the new stamp and says so', async () => {
    const user = userEvent.setup();
    showTech();
    expect(mutationSetup.get(UPDATE_NOTETAKER_SETTINGS)).toEqual({ refetchQueries: [{ query: NOTETAKER_SETTINGS }] });
    const limit = screen.getByRole('spinbutton', { name: new RegExp(en('notetaker.tech.settings.max_concurrent')) });
    await user.clear(limit);
    await user.type(limit, '3');
    await user.click(screen.getByRole('button', { name: en('notetaker.tech.settings.save') }));
    await waitFor(() => expect(mutationOf(UPDATE_NOTETAKER_SETTINGS)).toHaveBeenCalledTimes(1));
    expect(mutationOf(UPDATE_NOTETAKER_SETTINGS).mock.calls[0][0].variables.input).toMatchObject({ max_concurrent: 3, enabled: true, default_language: 'mixed' });
    expect(await screen.findByText(en('notetaker.toast.settingsSaved'))).toBeInTheDocument();
  });

  it('keeps Save off while saving', () => {
    busy.add(UPDATE_NOTETAKER_SETTINGS);
    showTech();
    expect(screen.getByRole('button', { name: en('notetaker.tech.settings.save') })).toBeDisabled();
  });
});
