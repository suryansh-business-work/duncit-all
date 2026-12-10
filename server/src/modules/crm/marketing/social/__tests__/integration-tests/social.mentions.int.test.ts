/**
 * Instagram mentions end to end against a real database: the webhook names a
 * mention, it is stored once, what the person wrote is read back (or the
 * reason it could not be is kept), and Social Accounts › Mentions lists them.
 * Only the Graph read and the app keys are mocked.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/instagram.mentions', () => ({ readMention: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.ai', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.ai'),
  analyzePendingComments: jest.fn(() => Promise.resolve({})),
}));
jest.mock('@modules/crm/marketing/social/social.chat.score', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.chat.score'),
  scorePendingChats: jest.fn(() => Promise.resolve({})),
}));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { readMention } from '../../providers/instagram.mentions';
import { socialCredentials } from '../../social.credentials';
import { socialInboxResolvers } from '../../social.inbox.resolver';
import { SocialMentionModel } from '../../social.mention.model';
import { listMentions } from '../../social.mentions';
import { SocialAccountModel } from '../../social.model';
import { processMetaWebhookOutcome } from '../../social.webhook.process';

const read = readMention as jest.Mock;
const creds = socialCredentials as jest.Mock;
const CREDS = { clientId: 'c', clientSecret: 's', redirectUri: 'r', version: 'v23.0' };
const MEDIA = '17900000000000001';
const COMMENT = '17800000000000002';
const AT = 1_764_000_000;

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: String(17_841_400_000_000_000 + Math.floor(Math.random() * 1e6)),
    name: 'Duncit Pune',
    access_token: 'plain-token',
    ...over,
  });

const mention = (externalId: string, value: Record<string, string>) => ({
  object: 'instagram',
  entry: [{ id: externalId, time: AT, changes: [{ field: 'mentions', value }] }],
});

beforeEach(() => {
  read.mockReset();
  creds.mockReset().mockResolvedValue(CREDS);
});

describe('a mention from the webhook', () => {
  it('is stored once with what the person wrote, read back as our account', async () => {
    const ig = await account();
    read.mockResolvedValue({ username: 'meera', text: 'Loved it @duncit', permalink: 'https://instagram.com/p/x', media_type: 'IMAGE', posted_at: null });

    await expect(processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA }))).resolves.toMatchObject({ events: 1, stored: 1 });
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ external_id: ig.external_id }), CREDS, { media_id: MEDIA, comment_id: '' });
    const saved = await SocialMentionModel.findOne({ account_id: String(ig._id) }).lean();
    expect(saved).toMatchObject({ platform: 'INSTAGRAM', media_id: MEDIA, comment_id: '', username: 'meera', text: 'Loved it @duncit', media_type: 'IMAGE', read_error: '' });
    expect(saved?.mentioned_at).toEqual(new Date(AT * 1000));

    // Meta delivers again: nothing new, and Instagram is not asked twice.
    await expect(processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA }))).resolves.toMatchObject({ stored: 0, duplicates: 1 });
    expect(read).toHaveBeenCalledTimes(1);
    expect(await SocialMentionModel.countDocuments({ account_id: String(ig._id) })).toBe(1);
  });

  it('keeps a comment mention apart from a caption mention of the same post', async () => {
    const ig = await account();
    read.mockResolvedValue({ username: 'arjun', text: '@duncit see you', permalink: '', media_type: 'VIDEO', posted_at: null });
    await processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA }));
    await processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA, comment_id: COMMENT }));
    expect(read).toHaveBeenLastCalledWith(expect.anything(), CREDS, { media_id: MEDIA, comment_id: COMMENT });
    expect(await SocialMentionModel.countDocuments({ account_id: String(ig._id) })).toBe(2);
  });

  it('is kept with the reason when what they wrote cannot be read', async () => {
    const ig = await account();
    read.mockRejectedValue(new Error('Instagram: (#10) Application does not have permission'));
    await expect(processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA }))).resolves.toMatchObject({ stored: 1, failed: 0 });
    const saved = await SocialMentionModel.findOne({ account_id: String(ig._id) }).lean();
    expect(saved).toMatchObject({ username: '', text: '', read_error: 'Instagram: (#10) Application does not have permission' });
  });

  it('keeps a refusal that is not an Error as its text', async () => {
    const ig = await account();
    read.mockRejectedValue('rate limited');
    await processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA }));
    expect((await SocialMentionModel.findOne({ account_id: String(ig._id) }).lean())?.read_error).toBe('rate limited');
  });

  it('is kept with the reason when the app the account came through has no keys', async () => {
    const ig = await account();
    creds.mockResolvedValue(null);
    await processMetaWebhookOutcome(mention(ig.external_id, { media_id: MEDIA }));
    expect(read).not.toHaveBeenCalled();
    expect((await SocialMentionModel.findOne({ account_id: String(ig._id) }).lean())?.read_error).toBe('The app this account was connected through has no keys any more.');
  });

  it('is dropped for an account nobody connected', async () => {
    await expect(processMetaWebhookOutcome(mention('17841499999999999', { media_id: MEDIA }))).resolves.toMatchObject({ unknown_account: 1, stored: 0 });
    expect(await SocialMentionModel.countDocuments({ media_id: MEDIA, account_id: 'none' })).toBe(0);
  });
});

describe('the Mentions list', () => {
  const store = (accountId: string, over: Record<string, unknown>) =>
    SocialMentionModel.create({ account_id: accountId, platform: 'INSTAGRAM', media_id: new Types.ObjectId().toHexString(), mentioned_at: new Date(), ...over });

  it('lists newest first with the account’s name and the kind, of one account or all', async () => {
    const pune = await account({ name: 'Duncit Pune' });
    const delhi = await account({ name: 'Duncit Delhi' });
    await store(String(pune._id), { username: 'meera', text: 'old', mentioned_at: new Date('2026-12-01T10:00:00Z') });
    await store(String(delhi._id), { comment_id: COMMENT, username: 'arjun', text: 'new', mentioned_at: new Date('2026-12-09T10:00:00Z') });

    const all = await listMentions(null, null);
    const ours = all.filter((row) => [String(pune._id), String(delhi._id)].includes(row.account_id));
    expect(ours.map((row) => [row.account_name, row.kind, row.username, row.text])).toEqual([
      ['Duncit Delhi', 'COMMENT', 'arjun', 'new'],
      ['Duncit Pune', 'CAPTION', 'meera', 'old'],
    ]);
    expect(ours[0]).toMatchObject({ platform: 'INSTAGRAM', permalink: '', media_type: '', read_error: '', mentioned_at: '2026-12-09T10:00:00.000Z' });

    const onlyPune = await listMentions(String(pune._id));
    expect(onlyPune.map((row) => row.text)).toEqual(['old']);
  });

  it('shows an empty name for a mention whose account is gone, and keeps the limit between 1 and 200', async () => {
    const gone = new Types.ObjectId().toHexString();
    await store(gone, { text: 'a', mentioned_at: new Date('2026-12-02T10:00:00Z') });
    await store(gone, { text: 'b', mentioned_at: new Date('2026-12-03T10:00:00Z') });
    expect(await listMentions(gone, 1)).toEqual([expect.objectContaining({ text: 'b', account_name: '' })]);
    expect(await listMentions(gone, 0)).toHaveLength(1);
    expect(await listMentions(gone, 500)).toHaveLength(2);
  });

  it('is for the Inbox roles only', async () => {
    const editor = makeContext({ roles: ['MARKETING_EDITOR'] });
    const outsider = makeContext({ roles: ['CLUB_ADMIN'] });
    await expect(socialInboxResolvers.Query.socialMentions(undefined, { account_id: new Types.ObjectId().toHexString() }, editor)).resolves.toEqual([]);
    expect(() => socialInboxResolvers.Query.socialMentions(undefined, {}, outsider)).toThrow();
  });
});
