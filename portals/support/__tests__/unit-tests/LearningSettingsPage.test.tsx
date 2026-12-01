import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import TutorialSettingsPage from '../../src/pages/tutorials/settings/TutorialSettingsPage';
import { renderWithProviders } from '../testkit';
import {
  makeSettings,
  settingsErrorMock,
  settingsMock,
  updateSettingsMock,
  updateSettingsRefusalMock,
} from '../mocks/learnings.mock';

/** Learnings › Settings: storage, validations and member actions, saved together. */
const renderPage = (mocks = [settingsMock()]) => renderWithProviders(<TutorialSettingsPage />, { mocks });
const loaded = () => screen.findByTestId('tutorial-settings-form');
const save = () => screen.getByTestId('tutorial-settings-save');
const radio = (storage: string) => within(screen.getByTestId(`tutorial-storage-${storage}`)).getByRole('radio');

describe('TutorialSettingsPage', () => {
  it('shows what is saved and offers nothing to save until something changes', async () => {
    renderPage();
    await loaded();
    expect(radio('AUTO')).toBeChecked();
    expect(screen.getByTestId('tutorial-settings-max-mb')).toHaveValue(100);
    expect(screen.getByTestId('tutorial-settings-min-length')).toHaveValue(10);
    expect(screen.getByRole('switch', { name: 'Share with a tracked link' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Download the video' })).not.toBeChecked();
    expect(save()).toBeDisabled();
    expect(screen.getByText(/^Last saved /)).toBeInTheDocument();
  });

  it('saves the store, the limits and the switches in one go', async () => {
    const answer = makeSettings({ video_storage: 'VPS', max_video_mb: 200, allow_download: true });
    renderPage([settingsMock(), updateSettingsMock({ video_storage: 'VPS', max_video_mb: 200, allow_download: true, allow_share: true }, answer)]);
    await loaded();
    fireEvent.click(radio('VPS'));
    fireEvent.change(screen.getByTestId('tutorial-settings-max-mb'), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Download the video' }));
    fireEvent.click(save());
    // Saved: the answer is now what the form holds, so there is nothing left to save.
    await waitFor(() => expect(save()).toBeDisabled());
    expect(radio('VPS')).toBeChecked();
    expect(screen.getByTestId('tutorial-settings-max-mb')).toHaveValue(200);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('warns that ImageKit takes less than the size typed', async () => {
    renderPage();
    await loaded();
    expect(screen.queryByTestId('tutorial-storage-cap')).toBeNull();
    fireEvent.click(radio('IMAGEKIT'));
    expect(await screen.findByTestId('tutorial-storage-cap')).toHaveTextContent('20 MB');
    fireEvent.change(screen.getByTestId('tutorial-settings-max-mb'), { target: { value: '15' } });
    await waitFor(() => expect(screen.queryByTestId('tutorial-storage-cap')).toBeNull());
  });

  it('refuses a size and a length outside the bounds before sending anything', async () => {
    renderPage();
    await loaded();
    fireEvent.change(screen.getByTestId('tutorial-settings-max-mb'), { target: { value: '301' } });
    fireEvent.change(screen.getByTestId('tutorial-settings-min-length'), { target: { value: '200' } });
    fireEvent.click(save());
    expect(await screen.findByText('Use a whole number from 1 to 300.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('tutorial-settings-max-mb'), { target: { value: '100' } });
    fireEvent.click(save());
    expect(await screen.findByText('The shortest length cannot be more than the longest.')).toBeInTheDocument();
  });

  it('puts everything back with Reset', async () => {
    renderPage();
    await loaded();
    fireEvent.click(screen.getByRole('switch', { name: 'Comment' }));
    expect(screen.getByRole('switch', { name: 'Comment' })).not.toBeChecked();
    fireEvent.click(screen.getByTestId('tutorial-settings-reset'));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Comment' })).toBeChecked());
    expect(save()).toBeDisabled();
  });

  it('shows the server\'s field message when it refuses the save', async () => {
    renderPage([settingsMock(), updateSettingsRefusalMock('Validation failed', ['Allow at least one video format'])]);
    await loaded();
    fireEvent.click(screen.getByRole('switch', { name: 'Comment' }));
    fireEvent.click(save());
    expect(await screen.findByText('Allow at least one video format')).toBeInTheDocument();
  });

  it('says so when the settings cannot be read', async () => {
    renderPage([settingsErrorMock()]);
    expect(await screen.findByText("Couldn't load the settings.")).toBeInTheDocument();
  });
});
