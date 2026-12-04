import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import VenueSetupFrame from '../VenueSetupFrame';
import { MY_VENUES_SETUP, type SetupListVenue } from '../queries';

const h = vi.hoisted(() => ({
  result: { data: undefined as unknown, loading: false, error: undefined as unknown, refetch: vi.fn() },
  queried: [] as unknown[],
}));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (doc: unknown) => {
    h.queried.push(doc);
    return h.result;
  },
}));
vi.mock('../../../components/StudioPageHeader', () => ({ default: (p: { title: string }) => <h1 data-testid="header">{p.title}</h1> }));

const venue = (id: string): SetupListVenue => ({ id, venue_name: `Venue ${id}`, status: 'DRAFT', city: 'Pune', settings: { holidays: [] } });

const mount = () =>
  render(
    <MemoryRouter>
      <VenueSetupFrame icon={<span />} title="Leaves & Holidays" hint="Dates your venue is closed" testId="frame">
        {(v, refetch) => (
          <button type="button" data-testid="body" data-venue={v.id} onClick={() => void refetch()} />
        )}
      </VenueSetupFrame>
    </MemoryRouter>,
  );

beforeEach(() => {
  globalThis.localStorage.clear();
  h.queried = [];
  h.result = { data: undefined, loading: false, error: undefined, refetch: vi.fn() };
});

describe('VenueSetupFrame', () => {
  it('reads the owner’s venues and draws the hint and the body for the picked one, at any status', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1')] } };
    mount();
    expect(h.queried).toContain(MY_VENUES_SETUP);
    expect(screen.getByTestId('header')).toHaveTextContent('Leaves & Holidays');
    expect(screen.getByTestId('frame')).toHaveTextContent('Dates your venue is closed');
    expect(screen.getByTestId('body')).toHaveAttribute('data-venue', 'v1');
  });

  it('hands the body the re-read of the venues', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1')] } };
    mount();
    fireEvent.click(screen.getByTestId('body'));
    expect(h.result.refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the body on screen while a re-read is in flight', () => {
    h.result = { ...h.result, loading: true, data: { myVenues: [venue('v1')] } };
    mount();
    expect(screen.queryByTestId('venue-page-frame-loading')).toBeNull();
    expect(screen.getByTestId('body')).toBeInTheDocument();
  });

  it('shows a loader on the first read', () => {
    h.result = { ...h.result, loading: true };
    mount();
    expect(screen.getByTestId('venue-page-frame-loading')).toBeInTheDocument();
  });

  it('shows the server message when the venues cannot be read', () => {
    h.result = { ...h.result, error: { message: 'Venues are unavailable' } };
    mount();
    expect(screen.getByTestId('venue-page-frame-error')).toHaveTextContent('Venues are unavailable');
  });

  it('asks an owner with no venue to register one', () => {
    h.result = { ...h.result, data: { myVenues: [] } };
    mount();
    expect(screen.getByTestId('no-venues-alert')).toBeInTheDocument();
    expect(screen.queryByTestId('body')).toBeNull();
  });
});
