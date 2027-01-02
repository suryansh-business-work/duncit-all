import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderWithProviders } from '../../../../__tests__/testkit';
import HostVenueReviewsPage from '../HostVenueReviewsPage';
import { HOST_VENUE_REVIEWS_TABLE } from '../queries';
import { POD_ID, makeRow } from './fixtures';

vi.mock('@duncit/table', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/table')>()),
  DuncitTable: (await import('../../../../__tests__/table-mock')).DuncitTable,
}));

const rows = [
  makeRow(),
  makeRow({
    id: '66a0000000000000000000f2',
    host_name: '',
    city_name: '',
    review_status: 'REJECTED',
    ai_confidence: null,
    google_status: null,
  }),
];

const table: MockedResponse = {
  request: { query: HOST_VENUE_REVIEWS_TABLE, variables: () => true },
  result: { data: { hostVenueReviewsTable: { __typename: 'HostVenueReviewTable', rows, total: 2, page: 1, page_size: 50 } } },
};

describe('HostVenueReviewsPage', () => {
  it('lists each request with its venue and pod links, both checks and its status', async () => {
    renderWithProviders(<HostVenueReviewsPage />, { mocks: [table] });

    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(2));
    expect(screen.getByRole('heading', { name: 'External venue reviews' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'The Terrace Room' })[0]).toHaveAttribute('href', `/host-venue-reviews/${POD_ID}`);
    expect(screen.getAllByRole('link', { name: 'Sunday board games' })[0]).toHaveAttribute('href', `/pods/${POD_ID}`);

    const values = (field: string) => screen.getAllByTestId(`value-${field}`).map((node) => node.textContent);
    expect(values('ai_confidence')).toEqual(['82/100', 'Not scored']);
    expect(values('google_status')).toEqual(['Found on Google', 'Not checked yet']);
    expect(values('review_status')).toEqual(['Waiting for review', 'Rejected']);
    expect(values('host_name')).toEqual(['Ananya Iyer', '—']);
    expect(values('city_name')).toEqual(['Lucknow', '—']);
  });
});
