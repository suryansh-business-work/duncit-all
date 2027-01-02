import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import YourClubsSection from '../YourClubsSection';
import type { AdminClubRow } from '../queries';
import { fallbackT } from '../../../i18n/fallback';

const h = vi.hoisted(() => ({ useQuery: vi.fn() }));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: h.useQuery,
}));

const club = (id: string): AdminClubRow => ({
  id,
  club_name: `Club ${id}`,
  slug: id,
  cover_image_url: null,
  super_category: 'Wellness',
  category: 'Fitness',
  locality: 'Gomti Nagar',
  is_verified: true,
  followers_count: 12,
  total_pods: 4,
  upcoming_pods: 1,
  matched_venues_count: 2,
});

const mount = (result: { data?: unknown; loading?: boolean; error?: { message: string } }) => {
  h.useQuery.mockReturnValue({ data: undefined, loading: false, error: undefined, ...result });
  render(
    <MemoryRouter>
      <YourClubsSection />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
});

/** Club Studio's own clubs: one card each, and what stands in for them. */
describe('YourClubsSection', () => {
  it('draws a card for each club the signed-in user runs', () => {
    mount({ data: { myAdminClubsTable: { rows: [club('c1'), club('c2')] } } });
    expect(screen.getByTestId('admin-club-row-c1')).toHaveTextContent('Club c1');
    expect(screen.getByTestId('admin-club-row-c2')).toHaveTextContent('Club c2');
    expect(screen.queryByTestId('your-clubs-section-empty')).not.toBeInTheDocument();
  });

  it('opens on a search that says what it finds, with no second section title', () => {
    mount({ data: { myAdminClubsTable: { rows: [club('c1')] } } });
    expect(screen.getByPlaceholderText(fallbackT('clubAdmin.clubs.search'))).toBeInTheDocument();
    expect(screen.queryByText(fallbackT('mweb.clubStudio.yourClubs'))).not.toBeInTheDocument();
  });

  it('shows a spinner on the first load', () => {
    mount({ loading: true });
    expect(screen.getByTestId('your-clubs-section-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('your-clubs-section-empty')).not.toBeInTheDocument();
  });

  it('says why the clubs could not be read', () => {
    mount({ error: { message: 'Denied' } });
    expect(screen.getByTestId('your-clubs-section-error')).toHaveTextContent('Denied');
    expect(screen.queryByTestId('your-clubs-section-empty')).not.toBeInTheDocument();
  });

  it('says there are no clubs once read empty', () => {
    mount({ data: { myAdminClubsTable: { rows: [] } } });
    expect(screen.getByTestId('your-clubs-section-empty')).toHaveTextContent(fallbackT('mweb.clubStudio.noClubs'));
  });
});
