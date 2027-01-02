import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { Route } from 'react-router';
import { renderWithProviders } from '../../../../__tests__/testkit';
import ExternalVenuePage from '../ExternalVenuePage';
import ExternalVenuesPage from '../ExternalVenuesPage';
import { EXTERNAL_VENUE, EXTERNAL_VENUE_PODS_TABLE, EXTERNAL_VENUES_TABLE } from '../queries';

const h = vi.hoisted(() => ({ first: new Map<string, unknown>() }));

// The shared column-contract stub, plus a button standing in for a row click.
vi.mock('@duncit/table', async (importOriginal) => {
  const { DuncitTable } = await import('../../../../__tests__/table-mock');
  type Props = Parameters<typeof DuncitTable>[0] & { onRowClick?: (row: unknown) => void };
  return {
    ...(await importOriginal<typeof import('@duncit/table')>()),
    DuncitTable: (props: Props) => (
      <>
        <DuncitTable
          {...props}
          fetchRows={async (query) => {
            const result = await props.fetchRows(query);
            h.first.set(props.tableId ?? '', result.rows[0]);
            return result;
          }}
        />
        {props.onRowClick ? (
          <button type="button" onClick={() => props.onRowClick?.(h.first.get(props.tableId ?? ''))}>
            open row
          </button>
        ) : null}
      </>
    ),
  };
});

const venueRow = (over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalVenueRow',
  id: 'gp1',
  name: 'Chai Courtyard',
  address: '7 Vibhuti Khand',
  city_name: 'Lucknow',
  google_place_id: 'gp1',
  pods_count: 3,
  hosts_count: 2,
  booked_seats: 14,
  attended_seats: 11,
  latest_status: 'APPROVED',
  first_used_at: '2026-11-01T10:00:00.000Z',
  last_used_at: '2026-12-20T10:00:00.000Z',
  ...over,
});

const podRow = (over: Record<string, unknown> = {}) => ({
  __typename: 'ExternalVenuePodRow',
  id: 'p1',
  pod_code: 'pod-001',
  pod_title: 'Sunday board games',
  host_name: 'Asha Host',
  club_name: 'Weekend Club',
  club_admin_names: ['Rahul', 'Meera'],
  pod_date_time: '2026-12-20T10:00:00.000Z',
  booked_seats: 8,
  attended_seats: 6,
  review_status: 'APPROVED',
  cancelled: false,
  ...over,
});

const page = (rows: object[], __typename: string) => ({ __typename, rows, total: rows.length, page: 1, page_size: 50 });

const values = (field: string) => screen.getAllByTestId(`value-${field}`).map((node) => node.textContent);

const detail = (over: Record<string, unknown> = {}): MockedResponse => ({
  request: { query: EXTERNAL_VENUE, variables: { id: 'gp1' } },
  result: {
    data: {
      externalVenue: {
        __typename: 'ExternalVenue',
        row: venueRow(),
        landmark: 'By the mall',
        maps_url: 'https://maps.test/gp1',
        image_urls: ['https://img/a.jpg'],
        ...over,
      },
    },
  },
});

const pods: MockedResponse = {
  request: { query: EXTERNAL_VENUE_PODS_TABLE, variables: () => true },
  result: {
    data: {
      externalVenuePodsTable: page(
        [podRow(), podRow({ id: 'p2', host_name: '', club_name: '', club_admin_names: [], review_status: 'REJECTED', cancelled: true })],
        'ExternalVenuePodTable',
      ),
    },
  },
};

const routes = (
  <>
    <Route path="/external-venues" element={<ExternalVenuesPage />} />
    <Route path="/external-venues/:id" element={<ExternalVenuePage />} />
  </>
);

describe('Venues console: External venues', () => {
  it('lists each place with its totals and opens its record from the row', async () => {
    const list: MockedResponse = {
      request: { query: EXTERNAL_VENUES_TABLE, variables: () => true },
      result: {
        data: {
          externalVenuesTable: page(
            [venueRow(), venueRow({ id: 'address:b', city_name: '', latest_status: 'PENDING' })],
            'ExternalVenueTable',
          ),
        },
      },
    };
    renderWithProviders(<ExternalVenuesPage />, { mocks: [list, detail(), pods], initialEntries: ['/external-venues'], routes });

    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    expect(screen.getByRole('heading', { name: 'External venues' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Chai Courtyard' })[0]).toHaveAttribute('href', '/external-venues/gp1');
    expect(values('city_name')).toEqual(['Lucknow', '—']);
    expect(values('review_status')).toEqual(['Approved', 'Waiting for review']);
    expect(values('pods_count')).toEqual(['3', '3']);
    expect(values('booked_seats')).toEqual(['14', '14']);

    fireEvent.click(screen.getByRole('button', { name: 'open row' }));
    expect(await screen.findByText('Venue details from hosts')).toBeInTheDocument();
  });

  it('shows what hosts said about one place and every pod held there', async () => {
    renderWithProviders(<ExternalVenuePage />, { mocks: [detail(), pods], initialEntries: ['/external-venues/gp1'], routes });

    expect(await screen.findByText('By the mall')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Maps' })).toHaveAttribute('href', 'https://maps.test/gp1');
    expect(screen.getByRole('img', { name: 'Host photo 1 of the venue' })).toHaveAttribute('src', 'https://img/a.jpg');

    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    expect(values('host_name')).toEqual(['Asha Host', '—']);
    expect(values('club_name')).toEqual(['Weekend Club', '—']);
    expect(values('club_admin_names')).toEqual(['Rahul, Meera', '—']);
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });

  it('says when no host has uploaded a photo', async () => {
    renderWithProviders(<ExternalVenuePage />, {
      mocks: [detail({ image_urls: [] }), pods],
      initialEntries: ['/external-venues/gp1'],
      routes,
    });
    expect(await screen.findByText('No host has uploaded photos.')).toBeInTheDocument();
  });

  it('shows the server’s message when the place cannot be read', async () => {
    const failed: MockedResponse = {
      request: { query: EXTERNAL_VENUE, variables: { id: 'gp1' } },
      error: new Error('External venue not found'),
    };
    renderWithProviders(<ExternalVenuePage />, { mocks: [failed], initialEntries: ['/external-venues/gp1'], routes });
    expect(await screen.findByRole('alert')).toHaveTextContent('External venue not found');
    expect(screen.getByRole('heading', { name: 'External venues' })).toBeInTheDocument();
  });
});
