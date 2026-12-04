import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import ClubAdminWhatsappPage from './ClubAdminWhatsappPage';
import { ClubPodsHeader } from '../club-admin-club-pods-page/ClubAdminClubPodsPage/ClubPodsHeader';
import { renderWithProviders } from '../../__tests__/render';

// The panel has its own suite in @duncit/whatsapp-groups; here it only has to get the club.
vi.mock('@duncit/whatsapp-groups', () => ({
  ClubWhatsappPanel: ({ clubId }: { clubId: string }) => <div data-testid="club-wa-panel">{clubId}</div>,
}));

/** Club admin › one club › WhatsApp: the Clubs console's WhatsApp panel for the club in the address. */
describe('ClubAdminWhatsappPage', () => {
  afterEach(cleanup);

  it('shows the WhatsApp panel of the club in the address, and goes back to its pods', () => {
    renderWithProviders(<ClubAdminWhatsappPage />, { route: '/club-admin/clubs/c1/whatsapp', path: '/club-admin/clubs/:clubId/whatsapp' });
    expect(screen.getByRole('heading', { name: 'WhatsApp' }).tagName).toBe('H1');
    expect(screen.getByTestId('club-wa-panel').textContent).toBe('c1');
    fireEvent.click(screen.getByRole('link', { name: /Club pods/i }));
    expect(screen.getByTestId('location').textContent).toBe('/club-admin/clubs/c1');
  });

  it('is opened from the club’s pods page, beside Edit Club', () => {
    renderWithProviders(<ClubPodsHeader clubId="c1" clubName="Sketchers" />);
    fireEvent.click(screen.getByTestId('club-pods-whatsapp'));
    expect(screen.getByTestId('location').textContent).toBe('/club-admin/clubs/c1/whatsapp');
    expect(screen.getByTestId('club-pods-edit-club').getAttribute('href')).toBe('/club-admin/clubs/c1/edit');
  });
});
