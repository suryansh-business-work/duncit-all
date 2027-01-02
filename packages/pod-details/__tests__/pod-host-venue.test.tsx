import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import PodHostVenueCard, { POD_HOST_VENUE } from '../src/PodHostVenueCard';
import { POD_ID, mountSection, settle } from './harness';

const venue = {
  __typename: 'PodHostVenue',
  name: 'The Terrace Room',
  address: '14 Vipul Khand, Gomti Nagar',
  landmark: 'Opposite the city library',
  image_urls: ['https://cdn.example.test/terrace.jpg'],
  maps_url: 'https://www.google.com/maps/search/?api=1&query=terrace',
  review_status: 'PENDING',
  rejection_reason: null,
  commission_pct: 18,
};

const answer = (hostVenue: Record<string, unknown> | null) => ({
  request: { query: POD_HOST_VENUE, variables: { id: POD_ID } },
  result: { data: { pod: { __typename: 'Pod', id: POD_ID, host_venue: hostVenue } } },
});

const pod = { id: POD_ID, venue_id: null, pod_mode: 'PHYSICAL' };

describe('PodHostVenueCard', () => {
  it('warns that the venue is not Duncit’s and shows what the host entered', async () => {
    mountSection(<PodHostVenueCard pod={pod} />, [answer(venue)]);
    await settle();

    expect(screen.getByRole('alert')).toHaveTextContent('This is not a Duncit approved venue.');
    expect(screen.getByText('The Terrace Room')).toBeInTheDocument();
    expect(screen.getByText('Opposite the city library')).toBeInTheDocument();
    expect(screen.getByText('Waiting for review')).toBeInTheDocument();
    expect(screen.getByText('18%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Maps' })).toHaveAttribute('href', venue.maps_url);
    const photo = screen.getByRole('img', { name: 'Host photo 1 of the venue' });
    expect(photo).toHaveAttribute('src', venue.image_urls[0]);
    // A photo's corner is the smallest radius token (4px).
    expect(photo).toHaveStyle({ borderRadius: '4px' });
  });

  it('shows the rejection reason, and leaves out what is empty or withheld', async () => {
    mountSection(<PodHostVenueCard pod={pod} />, [
      answer({
        ...venue,
        address: '',
        landmark: '',
        image_urls: [],
        review_status: 'REJECTED',
        rejection_reason: 'No such place at this address',
        commission_pct: null,
      }),
    ]);
    await settle();

    expect(screen.getByText('No such place at this address')).toBeInTheDocument();
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByText('Duncit commission')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it.each([
    ['a Duncit venue pod', { ...pod, venue_id: 'venue-1' }],
    ['an online pod', { ...pod, pod_mode: 'VIRTUAL' }],
  ])('asks for nothing on %s', async (_label, other) => {
    const { container } = mountSection(<PodHostVenueCard pod={other} />, [answer(venue)]);
    await settle();

    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing for a pod with no host venue', async () => {
    const { container } = mountSection(<PodHostVenueCard pod={pod} />, [answer(null)]);
    await settle();

    expect(container).toBeEmptyDOMElement();
  });
});
