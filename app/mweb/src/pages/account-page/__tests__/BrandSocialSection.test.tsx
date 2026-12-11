import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { gql } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { BRAND_SOCIAL_LINKS_QUERY } from '@duncit/utils';

const logsMock = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('@duncit/logs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/logs')>()),
  logs: { mWeb: { error: logsMock.error, warn: vi.fn(), info: vi.fn() } },
}));

import BrandSocialSection from '../BrandSocialSection';

const query = gql(BRAND_SOCIAL_LINKS_QUERY);
const answer = (links: { platform: string; url: string; tooltip: string }[]): MockedResponse => ({
  request: { query },
  result: { data: { brandSocialLinks: links.map((link) => ({ __typename: 'BrandSocialLink', ...link })) } },
});
const renderSection = (mock: MockedResponse) =>
  render(
    <MockedProvider mocks={[mock]}>
      <BrandSocialSection />
    </MockedProvider>,
  );

afterEach(() => vi.clearAllMocks());

describe('BrandSocialSection', () => {
  it('shows “Follow Duncit” with each switched-on profile, opening in a new tab', async () => {
    renderSection(answer([{ platform: 'INSTAGRAM', url: 'https://instagram.com/duncit_app', tooltip: '' }]));
    const link = await screen.findByRole('link', { name: 'Instagram (opens in a new tab)' });
    expect(link).toHaveAttribute('href', 'https://instagram.com/duncit_app');
    expect(screen.getByRole('navigation', { name: 'Follow Duncit' })).toBeInTheDocument();
  });

  it('draws nothing when every network is off', async () => {
    const { container } = renderSection(answer([]));
    await waitFor(() => expect(container.firstChild).toBeNull());
    expect(logsMock.error).not.toHaveBeenCalled();
  });

  it('draws nothing and logs the failure when the links cannot be read', async () => {
    const { container } = renderSection({ request: { query }, result: { errors: [new GraphQLError('down')] } });
    await waitFor(() => expect(logsMock.error).toHaveBeenCalledWith('brand-social', 'links', expect.objectContaining({ error: expect.anything() })));
    expect(container.firstChild).toBeNull();
  });
});
