import '@testing-library/jest-dom/vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import { gql } from '@apollo/client';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { radii } from '@duncit/auth-tokens';
import { RENTABLE_PODS_QUERY } from '@duncit/utils';
import PodRentTab from '../PodRentTab';
import { isAnimated } from '../../../components/motion/__tests__/isAnimated';

const navigate = vi.fn();
vi.mock('react-router', () => ({ useNavigate: () => navigate }));

const pod = {
  __typename: 'RentablePod',
  id: 'r1',
  pod_id: 'jam-night',
  club_id: 'club-one',
  pod_title: 'Jam Night',
  pod_date_time: '2027-02-01T12:00:00.000Z',
  venue_name: 'The Loft',
  cover_url: 'https://cdn/cover.jpg',
  currency_symbol: '₹',
  from_rate: 100,
  item_count: 2,
};

describe('PodRentTab', () => {
  it('lists a rentable pod with a 4px-cornered cover and opens its rentals', async () => {
    render(
      <MockedProvider
        mockLinkDefaultOptions={{ delay: 0 }}
        mocks={[{ request: { query: gql(RENTABLE_PODS_QUERY) }, result: { data: { rentablePods: [pod] } } }]}
      >
        <PodRentTab />
      </MockedProvider>,
    );
    const row = await screen.findByTestId('shop-rent-pod-r1');
    const cover = row.querySelector('img') as HTMLImageElement;
    expect(getComputedStyle(cover.parentElement as HTMLElement).borderRadius).toBe(`${radii.xs}px`);
    expect(isAnimated(row)).toBe(true);
    fireEvent.click(row);
    expect(navigate).toHaveBeenCalledWith('/club/club-one/pod/jam-night?selectedtab_podshop=rent');
  });
});
