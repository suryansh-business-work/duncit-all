import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';

import OwnVenuePlacePreview from '../own-venue/OwnVenuePlacePreview';
import { HOST_VENUE_PLACE } from '../own-venue/queries';

const place = {
  place_id: 'p1',
  name: 'Cafe Blue',
  address: '1 Blue Street',
  maps_url: 'https://maps.example/p1',
  photos: [{ url: 'https://img.example/1.jpg', author_name: 'Asha', author_url: 'https://maps.example/asha' }],
};
const answer = {
  request: { query: HOST_VENUE_PLACE, variables: { place_id: 'p1', session_token: 's1' } },
  result: { data: { hostVenuePlace: place } },
};

describe('the picked Google place', () => {
  it('shows its address, credits each photo at the 4px photo corner, and unlinks', async () => {
    const onRemove = vi.fn();
    render(
      <MockedProvider mocks={[answer]}>
        <OwnVenuePlacePreview placeId="p1" sessionToken="s1" onRemove={onRemove} />
      </MockedProvider>,
    );
    expect(await screen.findByText('1 Blue Street')).toBeInTheDocument();
    const photo = screen.getByRole('img', { name: 'Cafe Blue' });
    expect(photo).toHaveStyle({ borderRadius: '4px' });
    expect(screen.getByRole('link', { name: 'Asha' })).toHaveAttribute('href', 'https://maps.example/asha');
    fireEvent.click(screen.getByTestId('own-venue-place-remove'));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
