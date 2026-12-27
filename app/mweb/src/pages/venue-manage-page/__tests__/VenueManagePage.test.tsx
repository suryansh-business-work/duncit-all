import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ApolloLink } from '@apollo/client';
import { Observable } from '@apollo/client/utilities';
import VenueManagePage from '../../VenueManagePage';
import { SmokeRoute } from '../../../__tests__/smoke-providers';

vi.mock('@duncit/availability-calendar', async (orig) => ({
  ...(await orig<object>()),
  UpcomingBookings: () => null,
  VenueSetupCard: (props: { venueId: string; onOpen: (target: { path: string }) => void }) => (
    <button type="button" data-testid="setup-card" onClick={() => props.onOpen({ path: '/venues/fees' })}>
      {props.venueId}
    </button>
  ),
}));

/** Answers the venue list; every other panel's request fails, as its own suite covers it. */
const link = (venues: { id: string; venue_name: string }[]) =>
  new ApolloLink(
    ({ operationName }) =>
      new Observable((observer) => {
        if (operationName !== 'MyVenuesDetails') {
          observer.error(new Error('not under test'));
          return;
        }
        const blank = {
          venue_type: '', capacity: 40, description: '', cover_image_url: '', country: '', city: 'Lucknow', state: '',
          locality: '', postal_code: '', amenities: [], tags: [], status: 'APPROVED', approved_at: null,
        };
        observer.next({ data: { myVenues: venues.map((venue) => ({ __typename: 'Venue', ...blank, ...venue })) } });
        observer.complete();
      }),
  );

const mount = (venues: { id: string; venue_name: string }[]) =>
  render(
    <SmokeRoute pattern="/venues/dashboard" concrete="/venues/dashboard" link={link(venues)}>
      <VenueManagePage />
    </SmokeRoute>,
  );

describe('VenueManagePage — setup checklist', () => {
  it('is about the selected venue and opens the page of the part picked in it', async () => {
    mount([{ id: 'v1', venue_name: 'Loft' }]);
    const card = await screen.findByTestId('setup-card');
    expect(card).toHaveTextContent('v1');
    fireEvent.click(card);
    expect(await screen.findByTestId('smoke-elsewhere')).toBeInTheDocument();
  });

  it('is not shown to an owner with no venue yet', async () => {
    mount([]);
    expect(await screen.findByTestId('venue-manage-screen')).toBeInTheDocument();
    expect(screen.queryByTestId('setup-card')).not.toBeInTheDocument();
  });
});
