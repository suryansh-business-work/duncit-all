import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { makeSocialAccount } from '../mocks';

vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}`, formatDate: (d: Date | string) => `day:${String(d)}` }),
}));

import AccountProfile from '../../src/pages/social-accounts-page/accounts/AccountProfile';
import AccountRow from '../../src/pages/social-accounts-page/accounts/AccountRow';

const instagram = (over: Parameters<typeof makeSocialAccount>[0] = {}) =>
  makeSocialAccount({ id: 'ig1', provider: 'INSTAGRAM', platform: 'INSTAGRAM', ...over });

describe('AccountProfile', () => {
  it('shows how many it follows and has posted, its bio and its website', () => {
    renderWithProviders(<AccountProfile account={instagram({ following: 1500, media_count: 37, bio: 'Real people,\nreal places.', website: 'https://duncit.com' })} />);
    expect(screen.getByTestId('social-profile-counts-ig1')).toHaveTextContent('Follows 1,500 accounts · 37 posts on the profile');
    expect(screen.getByTestId('social-profile-bio-ig1')).toHaveTextContent('Real people, real places.');
    const site = screen.getByTestId('social-profile-website-ig1');
    expect(site).toHaveAttribute('href', 'https://duncit.com');
    expect(site).toHaveAttribute('target', '_blank');
    expect(site).toHaveAttribute('rel', 'noopener noreferrer');
    expect(site).toHaveTextContent('Website: https://duncit.com');
  });

  it('says one account and one post in the singular, and keeps a counted zero', () => {
    const { rerender } = renderWithProviders(<AccountProfile account={instagram({ following: 1, media_count: 1 })} />);
    expect(screen.getByTestId('social-profile-counts-ig1')).toHaveTextContent('Follows 1 account · 1 post on the profile');
    rerender(<AccountProfile account={instagram({ following: 0, media_count: null })} />);
    expect(screen.getByTestId('social-profile-counts-ig1')).toHaveTextContent('Follows 0 accounts');
    expect(screen.getByTestId('social-profile-counts-ig1')).not.toHaveTextContent('posts');
  });

  it('never links a website that is not a web address', () => {
    renderWithProviders(<AccountProfile account={instagram({ bio: 'Hi', website: 'javascript:alert(1)' })} />);
    expect(screen.getByTestId('social-profile-bio-ig1')).toBeInTheDocument();
    expect(screen.queryByTestId('social-profile-website-ig1')).not.toBeInTheDocument();
  });

  it('shows nothing when the network said nothing about the profile', () => {
    const { container } = renderWithProviders(<AccountProfile account={instagram({ bio: null, website: '   ', following: undefined, media_count: null })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a bio alone when the profile has no website', () => {
    renderWithProviders(<AccountProfile account={instagram({ bio: 'Only words.', website: null })} />);
    expect(screen.getByTestId('social-profile-bio-ig1')).toHaveTextContent('Only words.');
    expect(screen.queryByTestId('social-profile-website-ig1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('social-profile-counts-ig1')).not.toBeInTheDocument();
  });

  it('is part of the account row', () => {
    const noop = vi.fn(async () => undefined);
    renderWithProviders(<AccountRow account={instagram({ bio: 'Pods across Lucknow.' })} onSync={noop} onReconnect={noop} onSetOwner={vi.fn()} onDisconnect={vi.fn()} />);
    expect(screen.getByTestId('social-profile-bio-ig1')).toHaveTextContent('Pods across Lucknow.');
  });
});
