import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import { HEADER_FOOTER_SPEC } from '../../src/pages/sections/header-footer-form';
import SettingsTabForm from '../../src/pages/settings/settings-form';
import type { StoreSettings } from '../../src/pages/settings/queries';
import { renderConsole } from './harness';

const SETTINGS = {
  announcement_enabled: true,
  announcement_text: 'Free delivery',
  announcement_link: '',
  home_greeting: '',
  nav_links: [],
  footer_links: [],
  pet_pod_clubs: ['pawfect'],
} as unknown as StoreSettings;

const CLUBS = { storeAdminPodClubs: [{ slug: 'pawfect', name: 'Pawfect Grooming', __typename: 'StorePodClub' }, { slug: 'walkers', name: 'Dog walkers', __typename: 'StorePodClub' }] };

const openTab = (clubs: Record<string, unknown> | Error) => {
  const onSave = vi.fn(async (_input: Record<string, unknown>) => true);
  renderConsole(<SettingsTabForm spec={HEADER_FOOTER_SPEC} settings={SETTINGS} saving={false} onSave={onSave} />, {
    StoreAdminLinkTargets: { storeAdminLinkTargets: [] },
    StoreAdminPodClubs: clubs,
  });
  return onSave;
};
const picker = () => screen.getByRole('combobox', { name: 'ecommPortal.sections.petPodClubs' });

describe('the Header & footer tab', () => {
  it('picks the clubs whose pods the store shows, by name, and saves them by slug', async () => {
    const onSave = openTab(CLUBS);
    expect(await screen.findByText('Pawfect Grooming')).toBeTruthy();
    expect(screen.getByText('ecommPortal.sections.petPodClubsHint')).toBeTruthy();
    expect(screen.getByText('ecommPortal.sections.greetingHint')).toBeTruthy();
    fireEvent.mouseDown(picker());
    fireEvent.click(await screen.findByRole('option', { name: 'Dog walkers' }));
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual({ ...SETTINGS, pet_pod_clubs: ['pawfect', 'walkers'] });
  });

  it('keeps the clubs already picked when the list cannot load, and says so', async () => {
    openTab(new Error('offline'));
    expect(await screen.findByText('ecommPortal.sections.petPodClubsFailed')).toBeTruthy();
    expect(screen.getByText('pawfect')).toBeTruthy();
  });

  it('adds a link row to the header on request', () => {
    openTab(CLUBS);
    fireEvent.click(screen.getAllByRole('button', { name: 'ecommPortal.sections.addLink' })[0]);
    expect(screen.getByLabelText(/ecommPortal\.sections\.linkLabel/)).toBeTruthy();
  });
});
