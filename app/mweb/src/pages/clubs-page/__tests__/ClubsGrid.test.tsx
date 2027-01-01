import '@testing-library/jest-dom/vitest';
import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';
import { clubCardFacts } from '@duncit/utils';
import ClubsGrid from '../ClubsGrid';
import { ACTIVE_ADS, type PublicAd } from '../../../components/ads/useActiveAds';

const ad = (overrides: Partial<PublicAd> = {}): PublicAd & { __typename: string } => ({
  __typename: 'PublicAd',
  id: 'ad-1',
  ad_type: 'IMAGE',
  media_url: 'https://cdn.example/ad-1.jpg',
  redirect_url: null,
  ad_title: 'Sponsored club promo',
  position: 'CLUB_LIST',
  ...overrides,
});

const adsMock = (ads: unknown[]) => ({
  request: { query: ACTIVE_ADS, variables: { position: 'CLUB_LIST' } },
  result: { data: { activeAds: ads } },
});

const makeClubs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `club-${i + 1}`,
    club_name: `Club ${i + 1}`,
  }));

const setup = (mocks: any[], ui: ReactElement) =>
  render(<MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>{ui}</MockedProvider>);

describe('ClubsGrid', () => {
  it('renders a card for each club with the pod count', () => {
    const clubs = makeClubs(3);
    // Five live pods for club-1, one for club-2, none for club-3.
    const pods = ['club-1', 'club-1', 'club-1', 'club-1', 'club-1', 'club-2'].map((club_id) => ({ club_id }));
    setup(
      [adsMock([])],
      <ClubsGrid clubs={clubs} facts={clubCardFacts<any, never>(pods, [])} onOpenPod={vi.fn()} onOpen={vi.fn()} />,
    );

    expect(screen.getByText('Club 1')).toBeInTheDocument();
    expect(screen.getByText('Club 2')).toBeInTheDocument();
    expect(screen.getByText('Club 3')).toBeInTheDocument();
    // podCount pluralization + default 0 for club-3
    expect(screen.getByText('5 pods')).toBeInTheDocument();
    expect(screen.getByText('1 pod')).toBeInTheDocument();
    expect(screen.getByText('0 pods')).toBeInTheDocument();
  });

  it('fires onOpen when a club card is opened', () => {
    const onOpen = vi.fn();
    const clubs = makeClubs(1);
    setup([adsMock([])], <ClubsGrid clubs={clubs} facts={clubCardFacts([], [])} onOpenPod={vi.fn()} onOpen={onOpen} />);

    fireEvent.click(screen.getByRole('button', { name: 'Club 1' }));
    expect(onOpen).toHaveBeenCalledWith(clubs[0]);
  });

  it('names the next pod, its category and opens each', () => {
    const onOpen = vi.fn();
    const onOpenPod = vi.fn();
    const clubs = [{ id: 'club-1', club_name: 'Club 1', category_id: 'cat-1', is_verified: true, followers_count: 12 }];
    const pod = { id: 'p1', pod_id: 'pod-1', club_id: 'club-1', pod_title: 'Pottery Sunday' };
    setup(
      [adsMock([])],
      <ClubsGrid
        clubs={clubs}
        facts={clubCardFacts([pod], [{ id: 'cat-1', name: 'Creative' }])}
        onOpenPod={onOpenPod}
        onOpen={onOpen}
      />,
    );

    expect(screen.getByText('Creative')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Club 1, Verified club, 12 Members' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pod-card-pod-1'));
    expect(onOpenPod).toHaveBeenCalledWith(pod);
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Club 1, 1 pod' }));
    expect(onOpen).toHaveBeenCalledWith(clubs[0]);
  });

  it("shows a club's picture or video as its cover", () => {
    const media = (url: string, type: string) => [{ url, type }];
    const clubs = [
      { id: 'club-1', club_name: 'Club 1', club_feature_images_and_videos: media('https://cdn.example/a.jpg', 'IMAGE') },
      { id: 'club-2', club_name: 'Club 2', club_feature_images_and_videos: media('https://cdn.example/b.mp4', 'VIDEO') },
    ];
    setup([adsMock([])], <ClubsGrid clubs={clubs} facts={clubCardFacts([], [])} onOpenPod={vi.fn()} onOpen={vi.fn()} />);

    expect(screen.getByTestId('club-card-club-1').querySelector('img')).toHaveAttribute('src', 'https://cdn.example/a.jpg');
    const video = screen.getByTestId('club-card-club-2').querySelector('video');
    expect(video).toHaveAttribute('loop');
  });

  it('weaves a sponsored ad card after every 6 clubs', async () => {
    const clubs = makeClubs(7);
    setup(
      [adsMock([ad()])],
      <ClubsGrid clubs={clubs} facts={clubCardFacts([], [])} onOpenPod={vi.fn()} onOpen={vi.fn()} />,
    );

    // Ad card appears once the CLUB_LIST query resolves.
    expect(await screen.findByTestId('ad-card')).toBeInTheDocument();
    expect(screen.getByText('Sponsored')).toBeInTheDocument();
    // All 7 clubs still render alongside the interleaved ad.
    expect(screen.getByText('Club 7')).toBeInTheDocument();
  });

  it('renders clubs only when no ad inventory is available', async () => {
    const clubs = makeClubs(8);
    setup([adsMock([])], <ClubsGrid clubs={clubs} facts={clubCardFacts([], [])} onOpenPod={vi.fn()} onOpen={vi.fn()} />);

    await waitFor(() => expect(screen.queryByTestId('ad-card')).not.toBeInTheDocument());
    expect(screen.getByText('Club 8')).toBeInTheDocument();
  });

  it('renders an empty grid without crashing when there are no clubs', () => {
    const { container } = setup(
      [adsMock([])],
      <ClubsGrid clubs={[]} facts={clubCardFacts([], [])} onOpenPod={vi.fn()} onOpen={vi.fn()} />,
    );
    expect(container.querySelector('.MuiCard-root')).toBeNull();
  });
});
