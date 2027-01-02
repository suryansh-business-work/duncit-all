import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import VenueRentedItemsPage from '../index';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';

const h = vi.hoisted(() => ({
  result: { data: undefined as unknown, loading: false, error: undefined as unknown },
  desk: [] as unknown[],
}));

vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useQuery: () => h.result }));
// The desk has its own suite in @duncit/venue-rentals; here only what the page hands it.
vi.mock('@duncit/venue-rentals', () => ({
  VenueRentalDesk: (p: Record<string, unknown>) => {
    h.desk.push(p);
    return (
      <>
        <div data-testid="desk-notice" />
        <div role="tabpanel">
          <div data-testid="panel-entry" />
        </div>
      </>
    );
  },
}));
vi.mock('../../../components/StudioPageHeader', () => ({ default: (p: { title: string }) => <h1>{p.title}</h1> }));

const mount = (venues: { id: string; venue_name: string; status: string; city: string }[]) => {
  h.result = { ...h.result, data: { myVenues: venues } };
  render(
    <MemoryRouter>
      <VenueRentedItemsPage />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  globalThis.localStorage.clear();
  h.desk = [];
  h.result = { data: undefined, loading: false, error: undefined };
});

describe('VenueRentedItemsPage', () => {
  it('mounts the owner’s desk for the picked venue and lets the open tab’s entries rise', () => {
    mount([{ id: 'v1', venue_name: 'Venue v1', status: 'APPROVED', city: 'Pune' }]);
    expect(h.desk.at(-1)).toMatchObject({ venueId: 'v1', surface: 'mweb', mode: 'owner', uploadSurface: 'MWEB' });
    expect(isAnimated(screen.getByTestId('panel-entry'))).toBe(true);
    // Only the tab's page moves: the notice and the tab strip stay put.
    expect(isAnimated(screen.getByTestId('desk-notice'))).toBe(false);
  });

  it('draws no desk for an owner with no venue', () => {
    mount([]);
    expect(screen.getByTestId('no-venues-alert')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-rented-items')).toBeNull();
  });
});
