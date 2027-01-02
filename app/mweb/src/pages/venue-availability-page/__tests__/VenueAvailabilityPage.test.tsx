import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import VenueAvailabilityPage from '../index';
import type { AvailabilityVenue } from '../queries';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';

const h = vi.hoisted(() => ({
  result: { data: undefined as unknown, loading: false, error: undefined as unknown, refetch: vi.fn() },
}));

vi.mock('@apollo/client/react', async (orig) => ({ ...(await orig<object>()), useQuery: () => h.result }));
// The module has its own suite in @duncit/availability-calendar; here only what the page does with it.
vi.mock('@duncit/availability-calendar', () => ({
  VENUE_SETTINGS_FRAGMENT: '',
  VenuePricingModule: (p: { venue: { id: string }; onVenueChanged: () => void }) => (
    <div data-testid="venue-pricing-module">
      <button type="button" data-testid="pricing-entry" data-venue={p.venue.id} onClick={p.onVenueChanged} />
    </div>
  ),
}));
vi.mock('../../../components/StudioPageHeader', () => ({ default: (p: { title: string }) => <h1>{p.title}</h1> }));

const venue = (status: string) => ({ id: 'v1', venue_name: 'Venue v1', status, city: 'Pune' }) as AvailabilityVenue;

const mount = (status: string) => {
  h.result = { ...h.result, data: { myVenues: [venue(status)] } };
  render(
    <MemoryRouter>
      <VenueAvailabilityPage />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  globalThis.localStorage.clear();
  h.result = { data: undefined, loading: false, error: undefined, refetch: vi.fn() };
});

describe('VenueAvailabilityPage', () => {
  it('lets the approved venue’s pricing module entries rise in turn, not the module itself', () => {
    mount('APPROVED');
    const entry = screen.getByTestId('pricing-entry');
    expect(entry).toHaveAttribute('data-venue', 'v1');
    expect(isAnimated(entry)).toBe(true);
    expect(isAnimated(screen.getByTestId('venue-pricing-module'))).toBe(false);
  });

  it('re-reads the venues after the module changes one', () => {
    mount('APPROVED');
    fireEvent.click(screen.getByTestId('pricing-entry'));
    expect(h.result.refetch).toHaveBeenCalledTimes(1);
  });

  it('says a venue still in review has nothing to price', () => {
    mount('PENDING');
    expect(screen.getByTestId('venue-availability-not-approved')).toHaveTextContent('PENDING');
    expect(screen.queryByTestId('venue-pricing-module')).toBeNull();
  });
});
