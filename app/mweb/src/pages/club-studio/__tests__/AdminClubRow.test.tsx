import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { radii } from '@duncit/auth-tokens';
import AdminClubRowCard from '../AdminClubRow';
import type { AdminClubRow } from '../queries';
import { fallbackT } from '../../../i18n/fallback';

const club: AdminClubRow = {
  id: 'c1',
  club_name: 'Run Club',
  slug: 'run-club',
  cover_image_url: null,
  category: 'Fitness',
  locality: 'Gomti Nagar',
  is_verified: false,
  followers_count: 12,
  total_pods: 4,
  upcoming_pods: 1,
  matched_venues_count: 2,
};

/** One club in Club Studio › Your Clubs: its figures and the doors the Partners console's clubs table offers. */
describe('AdminClubRowCard', () => {
  it('opens the club’s pods, its hosts and its edit page', () => {
    render(
      <MemoryRouter>
        <AdminClubRowCard club={club} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('admin-club-row-c1-pods')).toHaveAttribute('href', '/clubs/c1/pods');
    const hosts = screen.getByTestId('admin-club-row-c1-hosts');
    expect(hosts).toHaveAttribute('href', '/clubs/c1/hosts');
    expect(hosts).toHaveTextContent(fallbackT('clubAdmin.hosts.hostsAction'));
    expect(screen.getByTestId('admin-club-row-c1-edit')).toHaveAttribute('href', '/clubs/c1/edit');
    expect(screen.getByText('Fitness · Gomti Nagar')).toBeInTheDocument();
    expect(screen.getByTestId('admin-club-row-c1-followers')).toHaveTextContent(`12${fallbackT('clubAdmin.clubs.followers')}`);
    expect(screen.getByTestId('admin-club-row-c1-total')).toHaveTextContent(`4${fallbackT('clubAdmin.clubs.pods')}`);
  });

  it('says whether the club is verified', () => {
    const { unmount } = render(
      <MemoryRouter>
        <AdminClubRowCard club={club} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('admin-club-row-c1-verified')).toHaveTextContent(fallbackT('clubAdmin.clubs.unverified'));
    unmount();
    render(
      <MemoryRouter>
        <AdminClubRowCard club={{ ...club, is_verified: true }} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('admin-club-row-c1-verified')).toHaveTextContent(fallbackT('clubAdmin.clubs.verified'));
  });

  it('cuts the club’s cover at the photo corner', () => {
    render(
      <MemoryRouter>
        <AdminClubRowCard club={{ ...club, cover_image_url: 'https://cdn/cover.jpg' }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('img', { name: 'Run Club' }).parentElement).toHaveStyle({
      borderRadius: `${radii.xs}px`,
    });
  });
});
