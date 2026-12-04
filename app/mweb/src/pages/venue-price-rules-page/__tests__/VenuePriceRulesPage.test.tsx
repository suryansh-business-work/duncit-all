import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import VenuePriceRulesPage from '../index';
import { MY_VENUES_SWITCHER } from '../../venue-manage-page/queries';
import { SELECTED_VENUE_KEY } from '../../../hooks/useSelectedVenue';

const h = vi.hoisted(() => ({
  result: { data: undefined as unknown, loading: false, error: undefined as unknown },
  queried: [] as unknown[],
}));

vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (doc: unknown) => {
    h.queried.push(doc);
    return h.result;
  },
}));
// The editor has its own suite in @duncit/availability-calendar; here only what the page hands it.
vi.mock('@duncit/availability-calendar', () => ({
  VenuePricingPartEditor: (p: { venueId: string; part: string }) => <div data-testid="rules-editor" data-venue={p.venueId} data-part={p.part} />,
}));
vi.mock('../../../components/StudioPageHeader', () => ({
  default: (p: { title: string; info?: string }) => <h1 data-testid="header" data-info={p.info}>{p.title}</h1>,
}));

const venue = (id: string, status = 'DRAFT') => ({ id, venue_name: `Venue ${id}`, status, city: 'Pune' });

const mount = () =>
  render(
    <MemoryRouter>
      <VenuePriceRulesPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  globalThis.localStorage.clear();
  h.queried = [];
  h.result = { data: undefined, loading: false, error: undefined };
});

describe('VenuePriceRulesPage', () => {
  it('opens the price rules of the picked venue, at any status, with the page’s ⓘ text', () => {
    h.result = { ...h.result, data: { myVenues: [venue('v1')] } };
    mount();
    expect(h.queried).toContain(MY_VENUES_SWITCHER);
    const header = screen.getByTestId('header');
    expect(header).toHaveTextContent('Price Rules');
    expect(header.getAttribute('data-info')).toMatch(/weekends/);
    const editor = screen.getByTestId('rules-editor');
    expect(editor).toHaveAttribute('data-venue', 'v1');
    expect(editor).toHaveAttribute('data-part', 'rules');
  });

  it('opens the venue remembered from Venue Options', () => {
    globalThis.localStorage.setItem(SELECTED_VENUE_KEY, 'v2');
    h.result = { ...h.result, data: { myVenues: [venue('v1'), venue('v2', 'APPROVED')] } };
    mount();
    expect(screen.getByTestId('rules-editor')).toHaveAttribute('data-venue', 'v2');
  });

  it('shows a loader on the first read', () => {
    h.result = { ...h.result, loading: true };
    mount();
    expect(screen.getByTestId('venue-page-frame-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('rules-editor')).toBeNull();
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
    expect(screen.queryByTestId('rules-editor')).toBeNull();
  });
});
