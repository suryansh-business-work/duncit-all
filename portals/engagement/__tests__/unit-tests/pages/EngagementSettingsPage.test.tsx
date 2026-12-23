/**
 * Engagement > Settings: the inactive window loads, saves, and says so when
 * either fails.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import EngagementSettingsPage from '../../../src/pages/settings/EngagementSettingsPage';
import { ENGAGEMENT_SETTINGS, UPDATE_ENGAGEMENT_SETTINGS } from '../../../src/lib/queries';
import { renderAt } from '../../fixtures';

const { notifySuccess, notifyError } = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess,
  notifyError,
}));

const SETTINGS = { __typename: 'EngagementSettings', inactive_after_days: 30, highlight_inactive: true, updated_at: null };
const settingsMock = (): MockedResponse => ({ request: { query: ENGAGEMENT_SETTINGS }, result: { data: { engagementSettings: SETTINGS } } });
const saveMock = (fail = false): MockedResponse => ({
  request: { query: UPDATE_ENGAGEMENT_SETTINGS, variables: { input: { inactive_after_days: 45, highlight_inactive: true } } },
  result: fail ? { errors: [{ message: 'no' }] } : { data: { updateEngagementSettings: { ...SETTINGS, inactive_after_days: 45 } } },
});
const down: MockedResponse = { request: { query: ENGAGEMENT_SETTINGS }, result: { errors: [{ message: 'down' }] } };

const changeDaysAndSave = async () => {
  fireEvent.change(await screen.findByTestId('engagement-settings-days'), { target: { value: '45' } });
  fireEvent.click(screen.getByTestId('engagement-settings-save'));
};

beforeEach(() => {
  notifySuccess.mockClear();
  notifyError.mockClear();
});

describe('EngagementSettingsPage', () => {
  it('loads the window and saves a change', async () => {
    renderAt(<EngagementSettingsPage />, { mocks: [settingsMock(), saveMock()] });
    expect(screen.getByRole('progressbar', { name: 'Loading settings' })).toBeInTheDocument();
    await changeDaysAndSave();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Settings saved'));
  });

  it('says so when saving fails', async () => {
    renderAt(<EngagementSettingsPage />, { mocks: [settingsMock(), saveMock(true)] });
    await changeDaysAndSave();
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Settings could not be saved. Please try again.'));
  });

  it('says so when the settings cannot be loaded, and retries', async () => {
    renderAt(<EngagementSettingsPage />, { mocks: [down, settingsMock()] });
    expect(await screen.findByTestId('engagement-settings-error')).toHaveTextContent('Settings could not be loaded.');
    fireEvent.click(screen.getByTestId('engagement-settings-retry'));
    expect(await screen.findByTestId('engagement-settings-form')).toBeInTheDocument();
  });

  it('keeps the error showing when the retry fails too', async () => {
    renderAt(<EngagementSettingsPage />, { mocks: [down, down] });
    fireEvent.click(await screen.findByTestId('engagement-settings-retry'));
    await waitFor(() => expect(screen.getByTestId('engagement-settings-error')).toBeInTheDocument());
    expect(screen.queryByTestId('engagement-settings-form')).not.toBeInTheDocument();
  });
});
