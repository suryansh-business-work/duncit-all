import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { flush, renderWithProviders } from '../testkit';
import { makeProfileLinkSettings, profileLinkSettingsErrorMock, profileLinkSettingsMock, saveProfileLinksErrorMock, saveProfileLinksMock } from '../mocks';

const dialogsMock = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: dialogsMock.notify,
}));
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import ProfileLinksTab from '../../src/pages/social-accounts-page/profile-links/ProfileLinksTab';
import { profileLinksFormValues, profileLinksInput } from '../../src/pages/social-accounts-page/profile-links-form';

const renderTab = (mocks: MockedResponse[]) => renderWithProviders(<ProfileLinksTab />, { mocks });

/** What the form sends once X is switched on with the given link. */
const withX = (url: string) => {
  const values = profileLinksFormValues(makeProfileLinkSettings().links);
  values.links[4] = { platform: 'X', enabled: true, url, tooltip: '' };
  return profileLinksInput(values);
};

async function switchOnXAndSave(url: string) {
  await screen.findByRole('switch', { name: 'Show X' });
  await act(flush);
  fireEvent.click(screen.getByRole('switch', { name: 'Show X' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'X link' }), { target: { value: url } });
  await waitFor(() => expect(screen.getByTestId('profile-links-save')).toBeEnabled());
  fireEvent.click(screen.getByTestId('profile-links-save'));
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('ProfileLinksTab', () => {
  it('saves a newly switched-on network, says so, and shows it back from the server', async () => {
    const links = withX('https://x.com/duncit');
    const saved = makeProfileLinkSettings({ links, updated_at: '2026-12-11T09:00:00.000Z' });
    renderTab([profileLinkSettingsMock(), saveProfileLinksMock(links, saved), profileLinkSettingsMock(saved)]);
    expect(await screen.findByTestId('profile-links-last-saved')).toHaveTextContent('Last saved fmt:2026-12-10T10:00:00.000Z');
    await switchOnXAndSave('https://x.com/duncit');
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Profile links saved. Every website, app and portal shows them within a minute.', 'success'), {
      timeout: 4000,
    });
    await waitFor(() => expect(screen.getByTestId('profile-links-last-saved')).toHaveTextContent('Last saved fmt:2026-12-11T09:00:00.000Z'));
    expect(screen.getByRole('switch', { name: 'Show X' })).toBeChecked();
  });

  it('shows the server’s refusal when a save fails', async () => {
    renderTab([profileLinkSettingsMock(), saveProfileLinksErrorMock(withX('https://x.com/duncit'), 'Access denied')]);
    await switchOnXAndSave('https://x.com/duncit');
    await waitFor(() => expect(dialogsMock.notify).toHaveBeenCalledWith('Access denied', 'error'), { timeout: 4000 });
  });

  it('follows the server on who may edit, and leaves out the save time when never saved', async () => {
    renderTab([profileLinkSettingsMock(makeProfileLinkSettings({ can_edit: false, updated_at: null }))]);
    expect(await screen.findByTestId('profile-links-read-only')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-links-last-saved')).not.toBeInTheDocument();
  });

  it('says when the links cannot be read', async () => {
    renderTab([profileLinkSettingsErrorMock('Not allowed')]);
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-links-form')).not.toBeInTheDocument();
  });
});
