import { SocialAccountModel, SocialPostModel } from '../../../social.model';
import { SocialScheduledPostModel } from '../../../social.publish.model';
import { boostAccount, boostAccounts, boostablePosts } from '../../boost.posts';

const ACCOUNT = '6b0bd2a3b4d683873ae56ad9';
const lean = (rows: unknown) => ({ lean: () => Promise.resolve(rows) });
const sortedLean = (rows: unknown) => ({ sort: () => ({ limit: () => lean(rows) }) });

const accounts = (rows: unknown[]) => jest.spyOn(SocialAccountModel, 'find').mockReturnValue(lean(rows) as never);
const planned = (rows: unknown[]) => jest.spyOn(SocialScheduledPostModel, 'find').mockReturnValue(sortedLean(rows) as never);
const synced = (rows: unknown[]) => jest.spyOn(SocialPostModel, 'find').mockReturnValue(sortedLean(rows) as never);

const linked = { _id: ACCOUNT, external_id: 'ig1', handle: 'duncit._', meta: { page_id: 'page1' }, env_entry_id: 'e1' };

afterEach(() => jest.restoreAllMocks());

it('keeps only Instagram accounts linked to a Page, naming them by handle, name or id', async () => {
  const find = accounts([
    linked,
    { _id: 'a2', external_id: 'ig2', name: 'Named', meta: { page_id: 'p2' } },
    { _id: 'a3', external_id: 'ig3', meta: { page_id: 'p3' } },
    { _id: 'a4', external_id: 'ig4' },
  ]);
  await expect(boostAccounts()).resolves.toEqual([
    { id: ACCOUNT, name: 'duncit._', instagram_user_id: 'ig1', page_id: 'page1', env_entry_id: 'e1' },
    { id: 'a2', name: 'Named', instagram_user_id: 'ig2', page_id: 'p2', env_entry_id: '' },
    { id: 'a3', name: 'ig3', instagram_user_id: 'ig3', page_id: 'p3', env_entry_id: '' },
  ]);
  expect(find).toHaveBeenCalledWith({ platform: 'INSTAGRAM', status: 'CONNECTED' });
});

it('finds one account, and none for a bad or unknown id', async () => {
  accounts([linked]);
  await expect(boostAccount(ACCOUNT)).resolves.toMatchObject({ page_id: 'page1' });
  await expect(boostAccount('6b0bd2a3b4d683873ae56ad8')).resolves.toBeNull();
  await expect(boostAccount('nope')).resolves.toBeNull();
});

it('lists nothing without an account, and asks for no posts', async () => {
  accounts([]);
  const find = planned([]);
  await expect(boostablePosts()).resolves.toEqual([]);
  expect(find).not.toHaveBeenCalled();
});

it('merges posts published here with synced ones, newest first, each once', async () => {
  accounts([linked]);
  const target = (over: Record<string, unknown>) => ({
    account_id: ACCOUNT,
    platform: 'INSTAGRAM',
    status: 'PUBLISHED',
    external_id: 'm2',
    permalink: 'https://instagram.com/p/2',
    published_at: new Date('2026-12-26T10:00:00.000Z'),
    ...over,
  });
  planned([
    {
      text: 'From Duncit\nsecond line',
      targets: [
        target({}),
        target({ external_id: 'm3', published_at: undefined, permalink: undefined }),
        target({ platform: 'FACEBOOK', external_id: 'fb' }),
        target({ status: 'FAILED', external_id: 'bad' }),
        target({ external_id: '' }),
        target({ account_id: 'someone-else', external_id: 'x' }),
      ],
      published_at: new Date('2026-12-20T10:00:00.000Z'),
    },
    { targets: [target({ external_id: 'm4', published_at: undefined })] },
  ]);
  synced([
    { account_id: ACCOUNT, external_id: 'm1', text: 'Older', permalink: 'https://instagram.com/p/1', published_at: new Date('2026-12-01T00:00:00.000Z') },
    { account_id: ACCOUNT, external_id: 'm2', text: 'As Instagram has it', published_at: new Date('2026-12-26T10:00:00.000Z') },
    { account_id: ACCOUNT, external_id: 'm5', published_at: new Date('2025-01-01T00:00:00.000Z') },
  ]);
  const posts = await boostablePosts();
  expect(posts.map((p) => p.media_id)).toEqual(['m2', 'm3', 'm1', 'm5', 'm4']);
  expect(posts[0]).toMatchObject({ account_name: 'duncit._', caption: 'As Instagram has it', permalink: '' });
  expect(posts[1]).toMatchObject({ caption: 'From Duncit second line', permalink: '', published_at: '2026-12-20T10:00:00.000Z' });
  expect(posts[4]).toMatchObject({ caption: '', published_at: '1970-01-01T00:00:00.000Z' });
});
