import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { STUDIO_APPS_QUERY, type StudioAppTarget } from '@duncit/utils';

const logsMock = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  logs: { mWeb: { error: logsMock.error, warn: vi.fn(), info: vi.fn() } },
}));

import StudioAppCard from '../StudioAppCard';

const query = gql(STUDIO_APPS_QUERY);
const PLAY = 'https://play.google.com/store/apps/details?id=com.duncit.venue';
const APPLE = 'https://apps.apple.com/app/id6740000001';
const APPS = [
  { studio: 'venue', name: 'Venue Studio', mode: 'VENUE', play_store_url: PLAY, app_store_url: APPLE },
  { studio: 'host', name: 'Host Studio', mode: 'HOST', play_store_url: null, app_store_url: null },
  { studio: 'gig', name: 'Gig Jobs', mode: null, play_store_url: null, app_store_url: APPLE },
];
const answer: MockedResponse = {
  request: { query },
  result: { data: { studioApps: APPS.map((app) => ({ __typename: 'StudioApp', ...app })) } },
};
const renderCard = (target: StudioAppTarget, mock: MockedResponse = answer) =>
  render(
    <MockedProvider mocks={[mock]}>
      <StudioAppCard target={target} />
    </MockedProvider>,
  );

afterEach(() => vi.clearAllMocks());

describe('StudioAppCard', () => {
  it('names the studio app, says what it is for, and links both stores it is live on in a new tab', async () => {
    renderCard({ mode: 'VENUE' });
    expect(await screen.findByRole('heading', { name: 'Get the Venue Studio app' })).toBeInTheDocument();
    expect(screen.getByText('Run your venue, bookings and food orders from one app.')).toBeInTheDocument();

    const play = screen.getByRole('link', { name: 'Get it on Google Play, opens in a new tab' });
    expect(play).toHaveAttribute('href', PLAY);
    expect(play).toHaveAttribute('target', '_blank');
    expect(play).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Download on the App Store, opens in a new tab' })).toHaveAttribute('href', APPLE);
  });

  it('offers the Gig Jobs app on Gig Jobs, with only the store it is live on', async () => {
    renderCard({ studio: 'gig' });
    expect(await screen.findByText('Get the Gig Jobs app')).toBeInTheDocument();
    expect(screen.getByText('Find paid gigs near you, or post one, from one app.')).toBeInTheDocument();
    expect(screen.getByTestId('studio-app-card-app_store')).toBeInTheDocument();
    expect(screen.queryByTestId('studio-app-card-play')).not.toBeInTheDocument();
  });

  it('draws nothing for an app that is on no store yet', async () => {
    const { container } = renderCard({ mode: 'HOST' });
    await waitFor(() => expect(container.firstChild).toBeNull());
    expect(logsMock.error).not.toHaveBeenCalled();
  });

  it('draws nothing while loading, and nothing but a log line when the apps cannot be read', async () => {
    const { container } = renderCard({ mode: 'VENUE' }, { request: { query }, result: { errors: [new GraphQLError('down')] } });
    expect(container.firstChild).toBeNull();
    await waitFor(() =>
      expect(logsMock.error).toHaveBeenCalledWith('studio-apps', 'promo', expect.objectContaining({ error: expect.anything() })),
    );
    expect(container.firstChild).toBeNull();
  });
});
