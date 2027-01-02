import { render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import AuthPodBanner, { AUTH_POD } from '../AuthPodBanner';

const pod = (media: Array<{ url: string; type: string | null }>) => ({
  __typename: 'Pod',
  id: 'p1',
  pod_title: 'Sunday Pottery',
  pod_date_time: '2027-01-03T05:30:00.000Z',
  place_label: 'Gomti Nagar',
  locality: null,
  pod_images_and_videos: media.map((m) => ({ __typename: 'PodMedia', ...m })),
});

const show = (media: Array<{ url: string; type: string | null }>) =>
  render(
    <MockedProvider
      mocks={[
        {
          request: { query: AUTH_POD, variables: { clubSlug: 'clay', podSlug: 'pottery' } },
          result: { data: { podBySlugs: pod(media) } },
        },
      ]}
    >
      <MemoryRouter initialEntries={['/login?redirect=/club/clay/pod/pottery']}>
        <AuthPodBanner />
      </MemoryRouter>
    </MockedProvider>,
  );

describe('AuthPodBanner', () => {
  it("shows the pod's whole cover in a 16:9 thumbnail beside its title", async () => {
    show([{ url: 'https://cdn/pottery.jpg', type: 'IMAGE' }]);
    const image = await screen.findByTestId('auth-pod-banner-image');
    expect(image).toHaveAttribute('src', 'https://cdn/pottery.jpg');
    expect(image).toHaveStyle({ width: '96px', height: '54px', objectFit: 'contain' });
    expect(screen.getByTestId('auth-pod-banner-title')).toHaveTextContent('Sunday Pottery');
    expect(screen.getByTestId('auth-pod-banner-place')).toHaveTextContent('Gomti Nagar');
  });

  it('keeps the card with the event glyph when the pod has no photo', async () => {
    show([]);
    expect(await screen.findByTestId('auth-pod-banner-title')).toHaveTextContent('Sunday Pottery');
    expect(screen.queryByTestId('auth-pod-banner-image')).toBeNull();
  });
});
