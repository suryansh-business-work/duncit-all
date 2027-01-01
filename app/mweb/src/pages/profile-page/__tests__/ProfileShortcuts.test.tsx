import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import ProfileShortcuts from '../ProfileShortcuts';
import ProfileTopBar from '../ProfileTopBar';

const h = vi.hoisted(() => ({ goBack: vi.fn() }));

vi.mock('../../../hooks/useGoBack', () => ({ useGoBack: () => h.goBack }));
vi.mock('../ProfileHandleLink', () => ({
  default: (p: { username: string | null; fallback: string }) => (
    <div data-testid="handle" data-username={p.username ?? ''} data-fallback={p.fallback} />
  ),
}));
vi.mock('../UserHostPanel', () => ({ default: () => <div data-testid="host-panel" /> }));
vi.mock('../UserVenuePanel', () => ({ default: () => <div data-testid="venue-panel" /> }));
vi.mock('../ProfileAboutSection', () => ({
  default: (p: { onSaved: () => void }) => <button data-testid="about-saved" onClick={p.onSaved} />,
}));
vi.mock('../PetProfileSection', () => ({
  default: (p: { pet: { name: string } | null; onSaved: () => void }) => (
    <button data-testid="pet-saved" data-pet={p.pet?.name ?? ''} onClick={p.onSaved} />
  ),
}));

beforeEach(() => vi.clearAllMocks());

const shortcuts = (me: object = {}) => {
  const onSaved = vi.fn();
  render(<ProfileShortcuts me={me} onSaved={onSaved} />);
  return onSaved;
};

describe('ProfileShortcuts', () => {
  it.each([
    ['host', 'host-panel', 'User Host'],
    ['venue', 'venue-panel', 'User Venues'],
  ])('opens the %s panel in a titled sheet', (key, panel, title) => {
    shortcuts();
    expect(screen.queryByTestId(panel)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId(`profile-shortcut-${key}`));
    expect(screen.getByTestId(panel)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveTextContent(new RegExp(title, 'i'));
  });

  it('edits links and reports the save', () => {
    const onSaved = shortcuts();
    fireEvent.click(screen.getByTestId('profile-shortcut-links'));
    fireEvent.click(screen.getByTestId('about-saved'));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('names the pet shortcut after the pet and edits it', () => {
    const onSaved = shortcuts({ pet_profile: { name: 'Rex' } });
    expect(screen.getByTestId('profile-shortcut-pet')).toHaveTextContent('Rex');
    fireEvent.click(screen.getByTestId('profile-shortcut-pet'));
    expect(screen.getByTestId('pet-saved')).toHaveAttribute('data-pet', 'Rex');
    fireEvent.click(screen.getByTestId('pet-saved'));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('still offers the pet shortcut to a member without one', () => {
    shortcuts({ pet_profile: null });
    expect(screen.getByTestId('profile-shortcut-pet')).toHaveTextContent('Pet');
  });

  it('closes the sheet', async () => {
    shortcuts();
    fireEvent.click(screen.getByTestId('profile-shortcut-host'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('host-panel')).not.toBeInTheDocument());
  });
});

describe('ProfileTopBar', () => {
  it('titles the page with the handle, goes back and opens settings', () => {
    const onSettings = vi.fn();
    render(
      <MemoryRouter>
        <ProfileTopBar username="asha" onSettings={onSettings} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('handle')).toHaveAttribute('data-username', 'asha');
    expect(screen.getByTestId('handle')).toHaveAttribute('data-fallback', 'Profile');
    fireEvent.click(screen.getByTestId('profile-top-bar-back'));
    fireEvent.click(screen.getByTestId('profile-top-bar-settings'));
    expect(h.goBack).toHaveBeenCalledTimes(1);
    expect(onSettings).toHaveBeenCalledTimes(1);
  });
});
