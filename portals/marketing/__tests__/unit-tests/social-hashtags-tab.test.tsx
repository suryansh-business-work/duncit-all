import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';

vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${String(d)}` }),
}));

import HashtagsTab from '../../src/pages/social-accounts-page/hashtags/HashtagsTab';
import { SOCIAL_HASHTAG_SEARCH, type SocialHashtagPost, type SocialHashtagSearch } from '../../src/pages/social-accounts-page/hashtags/hashtags.queries';
import type { SocialAccount } from '../../src/pages/social-accounts-page/queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const post = (over: Partial<SocialHashtagPost> = {}) => ({
  __typename: 'SocialHashtagPost',
  id: '179001',
  caption: 'Sunday #runclub at the lake',
  media_type: 'IMAGE',
  permalink: 'https://instagram.com/p/a',
  posted_at: '2026-12-09T06:00:00.000Z',
  likes: 42,
  comments: 3,
  ...over,
});

const found = (over: Partial<SocialHashtagSearch> = {}) => ({
  __typename: 'SocialHashtagSearch',
  hashtag: 'runclub',
  hashtag_id: '17843853986012965',
  edge: 'TOP',
  account_id: 'a-1',
  account_name: 'Duncit Pune',
  used_this_week: 4,
  weekly_limit: 30,
  posts: [post(), post({ id: '179002', caption: 'Hidden likes', permalink: '', posted_at: null, likes: null, comments: null })],
  ...over,
});

const searchMock = (variables: Record<string, unknown>, result: MockedResponse['result']): MockedResponse => ({
  request: { query: SOCIAL_HASHTAG_SEARCH, variables },
  result,
});

const search = (value: string) => {
  fireEvent.change(screen.getByTestId('hashtag-input'), { target: { value } });
  fireEvent.click(screen.getByTestId('hashtag-search'));
};

describe('HashtagsTab', () => {
  it('searches the hashtag through the automatic account and lists the posts, a hidden count as hidden, not 0', async () => {
    const mocks = [searchMock({ hashtag: 'runclub', edge: 'TOP', account_id: null }, { data: { socialHashtagSearch: found() } })];
    renderWithProviders(<HashtagsTab accounts={[]} />, { mocks });
    search('#RunClub');
    expect(await screen.findByText('Sunday #runclub at the lake')).toBeInTheDocument();
    expect(screen.getByText(t('marketing.socialHashtags.resultTitle', { vars: { hashtag: 'runclub', count: 2 } }))).toBeInTheDocument();
    expect(screen.getByText(t('marketing.socialHashtags.allowance', { vars: { account: 'Duncit Pune', used: 4, limit: 30 } }))).toBeInTheDocument();
    expect(screen.getByText('fmt:2026-12-09T06:00:00.000Z')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getAllByText(t('marketing.socialHashtags.hidden'))).toHaveLength(2);
    const links = screen.getAllByRole('link', { name: t('marketing.socialHashtags.open') });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://instagram.com/p/a');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
    // Opening it does not also count as a click on the row.
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    links[0].dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it('searches through the picked account', async () => {
    const accounts = [{ id: 'a-2', platform: 'INSTAGRAM', name: 'Duncit Lucknow', handle: 'duncitlko' } as SocialAccount];
    const mocks = [searchMock({ hashtag: 'runclub', edge: 'TOP', account_id: 'a-2' }, { data: { socialHashtagSearch: found({ account_id: 'a-2', account_name: 'Duncit Lucknow', posts: [] }) } })];
    renderWithProviders(<HashtagsTab accounts={accounts} />, { mocks });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: t('marketing.socialHashtags.account') }));
    fireEvent.click(screen.getByRole('option', { name: 'Duncit Lucknow (@duncitlko)' }));
    search('runclub');
    expect(await screen.findByText(t('marketing.socialHashtags.allowance', { vars: { account: 'Duncit Lucknow', used: 4, limit: 30 } }))).toBeInTheDocument();
  });

  it('shows why Instagram refused, such as the weekly allowance being used up', async () => {
    const mocks = [searchMock({ hashtag: 'newtag', edge: 'TOP', account_id: null }, { errors: [new GraphQLError('Instagram allows 30 different hashtags per account in 7 days')] })];
    renderWithProviders(<HashtagsTab accounts={[]} />, { mocks });
    search('newtag');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Instagram allows 30 different hashtags per account in 7 days'));
    expect(screen.queryByTestId('hashtag-result')).not.toBeInTheDocument();
  });
});
