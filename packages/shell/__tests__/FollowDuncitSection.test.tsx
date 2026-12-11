import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { BRAND_SOCIAL_LINKS_QUERY } from '@duncit/utils';

const logger = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  createLogger: () => logger,
}));

import { FollowDuncitSection } from '../src/chrome/ProfilePage/details/FollowDuncitSection';

const query = gql(BRAND_SOCIAL_LINKS_QUERY);
const answer = (links: { platform: string; url: string; tooltip: string }[]): MockedResponse => ({
  request: { query },
  result: { data: { brandSocialLinks: links.map((link) => ({ __typename: 'BrandSocialLink', ...link })) } },
});
const renderSection = (mock: MockedResponse) =>
  render(
    <MockedProvider mocks={[mock]}>
      <FollowDuncitSection />
    </MockedProvider>,
  );

afterEach(() => vi.clearAllMocks());

describe('FollowDuncitSection', () => {
  it('shows a “Follow Duncit” card with each switched-on profile, in display order', async () => {
    renderSection(
      answer([
        { platform: 'X', url: 'https://x.com/duncit', tooltip: 'News first' },
        { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: '' },
      ]),
    );
    expect(await screen.findByRole('region', { name: 'Follow Duncit' })).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['https://facebook.com/duncitapp', 'https://x.com/duncit']);
    expect(screen.getByRole('link', { name: 'X (opens in a new tab)' })).toHaveAccessibleDescription('News first');
  });

  it('draws nothing when every network is off', async () => {
    const { container } = renderSection(answer([]));
    await waitFor(() => expect(container.firstChild).toBeNull());
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('draws nothing and logs the failure when the links cannot be read', async () => {
    const { container } = renderSection({ request: { query }, result: { errors: [new GraphQLError('down')] } });
    await waitFor(() => expect(logger.error).toHaveBeenCalledWith('brand-social', 'links', expect.objectContaining({ error: expect.anything() })));
    expect(container.firstChild).toBeNull();
  });
});
