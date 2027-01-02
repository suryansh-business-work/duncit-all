import '@testing-library/jest-dom/vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GigBoard, MyGigJobs } from '@duncit/gig-jobs';

import { gig, renderGig, surfaceOf, viewer } from './gig-harness';

describe('the Gig Jobs board', () => {
  it('heads the list with My posts, my profile, the count and a floating Post button', async () => {
    const surface = surfaceOf({ back: vi.fn(), selectedLocationId: 'loc1' });
    renderGig(<GigBoard />, { surface });
    expect(await screen.findByTestId('gig-count')).toHaveTextContent('1 open gig in Lucknow');
    expect(screen.getByRole('heading', { name: 'Photographer wanted' })).toBeInTheDocument();
    fireEvent.click(await screen.findByTestId('gig-my-posts'));
    fireEvent.click(screen.getByTestId('gig-post'));
    fireEvent.click(screen.getByRole('button', { name: 'My freelancer profile' }));
    fireEvent.click(screen.getByTestId('gig-back'));
    expect(surface.go).toHaveBeenNthCalledWith(1, '/gigs/mine');
    expect(surface.go).toHaveBeenNthCalledWith(2, '/gigs/new');
    expect(surface.openFreelancerProfile).toHaveBeenCalledTimes(1);
    expect(surface.back).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('gig-freelancer-banner')).not.toBeInTheDocument();
  });

  it('invites a member who is not a freelancer, and offers no posting without a posting role', async () => {
    const surface = surfaceOf();
    renderGig(<GigBoard />, {
      surface,
      answers: { GigViewer: () => ({ gigViewer: viewer({ poster_roles: [], is_freelancer: false }) }) },
    });
    fireEvent.click(await screen.findByTestId('gig-freelancer-banner'));
    expect(surface.openFreelancerProfile).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId('gig-count')).toHaveTextContent(/^1 open gig$/);
    expect(screen.queryByTestId('gig-post')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gig-my-posts')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gig-back')).not.toBeInTheDocument();
  });

  it('filters by a category tile and by the city chip in the search bar', async () => {
    const { asked } = renderGig(<GigBoard />);
    const food = await screen.findByRole('button', { name: 'Food & Catering' });
    expect(food).toHaveTextContent('Food');
    fireEvent.click(food);
    await waitFor(() => expect(asked('GigJobs').at(-1)?.variables.filter).toMatchObject({ category_id: 'c2' }));
    expect(food).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByTestId('gig-filter-city'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Lucknow' }));
    await waitFor(() => expect(asked('GigJobs').at(-1)?.variables.filter).toMatchObject({ location_id: 'loc1' }));

    fireEvent.click(screen.getByTestId('gig-filter-city'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'All cities' }));
    await waitFor(() => expect(screen.getByTestId('gig-filter-city')).toHaveTextContent('All cities'));
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId('gig-filter-city'));
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'All categories' }));
    await waitFor(() => expect(food).toHaveAttribute('aria-pressed', 'false'));
  });

  it('searches as the member types, and names a city that has no display name', async () => {
    const { asked } = renderGig(<GigBoard />, {
      answers: {
        AdminLocations: () => ({
          locations: [
            {
              id: 'loc2',
              location_name: null,
              country: 'India',
              country_code: 'IN',
              state: 'Uttar Pradesh',
              state_code: 'UP',
              city: 'Kanpur',
              location_pincode: '208001',
              location_zones: [],
            },
          ],
        }),
      },
    });
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'camera' } });
    await waitFor(() => expect(asked('GigJobs').at(-1)?.variables.filter).toMatchObject({ search: 'camera' }));
    fireEvent.click(screen.getByTestId('gig-filter-city'));
    expect(await screen.findByRole('menuitem', { name: 'Kanpur' })).toBeInTheDocument();
  });

  it('counts nothing on an empty board', async () => {
    renderGig(<GigBoard />, { answers: { GigJobs: () => ({ gigJobs: { total: 0, rows: [] } }) } });
    expect(await screen.findByTestId('gig-list-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('gig-count')).not.toBeInTheDocument();
  });

  it('shows what a card says: kind, place, roles, openings, status and my own marks', async () => {
    renderGig(<GigBoard />, {
      answers: {
        GigJobs: () => ({
          gigJobs: {
            total: 1,
            rows: [gig({ status: 'CLOSED', is_mine: true, viewer_interested: true, budget: null })],
          },
        }),
      },
    });
    const card = await screen.findByRole('listitem');
    expect(card).toHaveTextContent('Photography & Videography');
    expect(card).toHaveTextContent('Gomti Nagar');
    expect(card).toHaveTextContent('2 openings');
    expect(card).toHaveTextContent('Your gig');
    expect(card).toHaveTextContent('Contact shared');
    expect(card).toHaveTextContent('Closed');
  });
});

describe('My posts', () => {
  it('lists my gigs under a header, with the floating Post button', async () => {
    const surface = surfaceOf({ back: vi.fn() });
    renderGig(<MyGigJobs />, { surface });
    expect(await screen.findByRole('heading', { name: 'Photographer wanted' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gig-post'));
    fireEvent.click(screen.getByTestId('gig-back'));
    expect(surface.go).toHaveBeenCalledWith('/gigs/new');
    expect(surface.back).toHaveBeenCalledTimes(1);
  });
});
