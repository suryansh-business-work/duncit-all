import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { print } from 'graphql';
import VenueCalendarPage from '../index';
import { MY_VENUES_CALENDAR, type CalendarVenue } from '../queries';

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
// The calendar has its own suite in @duncit/availability-calendar; here only what the page hands it.
vi.mock('@duncit/availability-calendar', () => ({
  VenueCalendar: (p: { venueId: string; holidays: string[]; onVenueChanged: () => void }) => (
    <button type="button" data-testid="calendar" data-venue={p.venueId} data-holidays={p.holidays.join(',')} onClick={p.onVenueChanged} />
  ),
}));
vi.mock('../../../components/StudioPageHeader', () => ({ default: (p: { title: string }) => <h1 data-testid="header">{p.title}</h1> }));

const venue = (id: string, holidays?: string[] | null): CalendarVenue => ({
  id,
  venue_name: `Venue ${id}`,
  status: 'PENDING',
  city: 'Pune',
  settings: holidays === undefined ? null : { holidays },
});

const mount = () =>
  render(
    <MemoryRouter>
      <VenueCalendarPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  globalThis.localStorage.clear();
  h.queried = [];
  h.result = { data: undefined, loading: false, error: undefined, refetch: vi.fn() };
});

describe('VenueCalendarPage', () => {
  it('reads only the switcher fields and holidays, and shows the picked venue’s calendar at any status', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1', ['2026-12-25'])] } };
    mount();
    expect(h.queried).toContain(MY_VENUES_CALENDAR);
    expect(print(MY_VENUES_CALENDAR)).toMatch(/holidays/);
    expect(screen.getByTestId('header')).toHaveTextContent('Calendar');
    const calendar = screen.getByTestId('calendar');
    expect(calendar).toHaveAttribute('data-venue', 'v1');
    expect(calendar).toHaveAttribute('data-holidays', '2026-12-25');
  });

  it('hands the calendar no holidays for a venue that has no settings yet', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1')] } };
    mount();
    expect(screen.getByTestId('calendar')).toHaveAttribute('data-holidays', '');
  });

  it('hands the calendar no holidays when the settings carry none', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1', null)] } };
    mount();
    expect(screen.getByTestId('calendar')).toHaveAttribute('data-holidays', '');
  });

  it('re-reads the venues after the calendar writes a holiday', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1', [])] } };
    mount();
    fireEvent.click(screen.getByTestId('calendar'));
    expect(h.result.refetch).toHaveBeenCalledTimes(1);
  });

  it('shows a loader on the first read', () => {
    h.result = { ...h.result, loading: true };
    mount();
    expect(screen.getByTestId('venue-page-frame-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar')).toBeNull();
  });

  it('keeps the calendar on screen while a re-read is in flight', () => {
    h.result = { ...h.result, loading: true, data: { myVenues: [venue('v1', [])] } };
    mount();
    expect(screen.queryByTestId('venue-page-frame-loading')).toBeNull();
    expect(screen.getByTestId('calendar')).toBeInTheDocument();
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
    expect(screen.queryByTestId('calendar')).toBeNull();
  });
});
