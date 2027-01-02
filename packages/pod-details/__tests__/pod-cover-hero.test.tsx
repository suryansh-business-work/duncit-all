import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PodDetailsAppearanceContext, type PodDetailsAppearance } from '../src/appearance';
import PodCoverHero from '../src/PodCoverHero';

const mount = (appearance: PodDetailsAppearance, pod: Parameters<typeof PodCoverHero>[0]['pod']) =>
  render(
    <PodDetailsAppearanceContext.Provider value={appearance}>
      <PodCoverHero pod={pod} />
    </PodDetailsAppearanceContext.Provider>,
  );

const media = [
  { url: 'https://cdn/run.mp4', type: 'VIDEO' },
  { url: 'https://cdn/run.jpg', type: 'IMAGE' },
];

describe('PodCoverHero', () => {
  it('opens the member page on the first photo, named after the pod', () => {
    mount('member', { pod_title: 'Sunday Run', pod_images_and_videos: media });
    expect(screen.getByRole('img', { name: 'Sunday Run' })).toHaveAttribute('src', 'https://cdn/run.jpg');
  });

  it('draws the photo with no name when the pod has no title', () => {
    mount('member', { pod_images_and_videos: media });
    expect(screen.getByTestId('pod-cover-hero')).toHaveAttribute('alt', '');
  });

  it('draws nothing for a pod with no photo', () => {
    mount('member', { pod_title: 'Sunday Run', pod_images_and_videos: [media[0]] });
    expect(screen.queryByTestId('pod-cover-hero')).not.toBeInTheDocument();
  });

  it('leaves the console pages as they were', () => {
    mount('console', { pod_title: 'Sunday Run', pod_images_and_videos: media });
    expect(screen.queryByTestId('pod-cover-hero')).not.toBeInTheDocument();
  });
});
