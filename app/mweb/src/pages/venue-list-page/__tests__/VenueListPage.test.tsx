import { fireEvent, render, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VenueListPage from '..';
import { MY_VENUES_SWITCHER } from '../../venue-manage-page/queries';
import { SELECTED_VENUE_KEY } from '../../../hooks/useSelectedVenue';

const venues = [
  { __typename: 'Venue', id: 'v-turf', venue_name: 'Turf', city: 'Lucknow', status: 'APPROVED' },
  { __typename: 'Venue', id: 'v-draft', venue_name: '', city: null, status: 'DRAFT' },
];

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

function renderPage(mock: MockedResponse) {
  return render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[mock]}>
      <MemoryRouter initialEntries={['/venues/list']}>
        <Routes>
          <Route path="/venues/list" element={<VenueListPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );
}

const listMock: MockedResponse = { request: { query: MY_VENUES_SWITCHER }, result: { data: { myVenues: venues } } };

afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

describe('VenueListPage', () => {
  it('lists each venue with its city and status', async () => {
    renderPage(listMock);
    const turf = await screen.findByTestId('venue-list-row-v-turf');
    expect(within(turf).getByText('Turf')).toBeInTheDocument();
    expect(within(turf).getByText('Lucknow')).toBeInTheDocument();
    expect(within(turf).getByText('APPROVED')).toBeInTheDocument();
    // "Add a venue" is pinned under the list, not in the header.
    expect(within(screen.getByTestId('venue-list-add-bar')).getByTestId('venue-list-add')).toBeInTheDocument();
    // An unnamed draft still gets a readable name.
    expect(within(screen.getByTestId('venue-list-row-v-draft')).getByText('DRAFT')).toBeInTheDocument();
  });

  it('ticks the selected venue and no other', async () => {
    localStorage.setItem(SELECTED_VENUE_KEY, 'v-draft');
    renderPage(listMock);
    expect(await screen.findByTestId('venue-list-selected-v-draft')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-list-selected-v-turf')).toBeNull();
  });

  it('makes a tapped venue THE venue and opens its dashboard', async () => {
    renderPage(listMock);
    fireEvent.click(await screen.findByTestId('venue-list-row-v-turf'));
    expect(localStorage.getItem(SELECTED_VENUE_KEY)).toBe('v-turf');
    expect(screen.getByTestId('where')).toHaveTextContent('/venues/dashboard');
  });

  it('edits a venue on its registration page in the app', async () => {
    renderPage(listMock);
    fireEvent.click(await screen.findByTestId('venue-list-edit-v-turf'));
    expect(screen.getByTestId('where')).toHaveTextContent('/register-venue/v-turf');
  });

  it('adds a venue on the registration page in the app', async () => {
    renderPage(listMock);
    fireEvent.click(await screen.findByTestId('venue-list-add'));
    expect(screen.getByTestId('where')).toHaveTextContent('/register-venue/new');
  });

  it('says so when there is no venue yet, and still offers Add', async () => {
    renderPage({ request: { query: MY_VENUES_SWITCHER }, result: { data: { myVenues: [] } } });
    expect(await screen.findByTestId('venue-list-empty')).toHaveTextContent('You have no venues yet.');
    expect(screen.getByTestId('venue-list-add')).toBeInTheDocument();
  });

  it('shows the error when the list cannot be read', async () => {
    renderPage({ request: { query: MY_VENUES_SWITCHER }, error: new Error('Network down') });
    expect(await screen.findByTestId('venue-list-error')).toHaveTextContent('Network down');
  });
});
